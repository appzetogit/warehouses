const STATUS = {
    picked: 'picked_up',
    recd_at_rev_hub: 'in_transit',
    recd_at_fwd_hub: 'in_transit',
    recd_at_fwd_dc: 'in_transit',
    assigned_for_delivery: 'in_transit',
    ofd: 'out_for_delivery',
    delivered: 'delivered',
    cancelled_by_customer: 'cancelled',
    nc: 'undelivered',
    cid: 'undelivered',
    na: 'undelivered',
    rts: 'rto_initiated',
    rto: 'rto_initiated',
    'rts-d': 'rto_delivered',
    'rto-d': 'rto_delivered',
};

const phone = (value) => String(value || '').replace(/\D/g, '').slice(-10);
const address = (...parts) => parts.filter(Boolean).join(', ');
const rejected = (message) => Object.assign(new Error(message), { bookingRejected: true });

export class ShadowfaxProvider {
    name = 'shadowfax';

    constructor(token, { fetchImpl = globalThis.fetch } = {}) {
        this.token = token;
        this.fetch = fetchImpl;
        this.base = process.env.SHADOWFAX_ENV === 'production'
            ? 'https://dale.shadowfax.in/api'
            : 'https://dale.staging.shadowfax.in/api';
        this.service = process.env.SHADOWFAX_SERVICE === 'Surface' ? 'Surface' : 'Regular';
    }

    async request(path, payload) {
        const response = await this.fetch(this.base + path, {
            method: payload ? 'POST' : 'GET',
            headers: { Authorization: 'Token ' + this.token, 'Content-Type': 'application/json' },
            body: payload ? JSON.stringify(payload) : undefined,
            signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) throw new Error('Shadowfax request failed (HTTP ' + response.status + ')');
        return response.json();
    }

    async quoteShipment({ originPincode, destPincode, weightGrams }, { includeRate = false } = {}) {
        const surface = this.service === 'Surface';
        const legs = [
            ['seller_pickup', originPincode, surface ? 'Surface_Mkt' : 'Marketplace', 'pickup'],
            ['seller_delivery', originPincode, surface ? 'Surface_RTS' : 'RTS', 'return'],
            ['customer_delivery', destPincode, this.service, 'delivery'],
        ];
        const checks = await Promise.all(legs.map(async ([service, pincode, tier]) => {
            const query = new URLSearchParams({ service, pincodes: pincode });
            const results = await this.request('/v1/clients/serviceability/?' + query);
            if (!Array.isArray(results)) throw new Error('Invalid Shadowfax coverage response');
            return results.some((row) => String(row.code) === String(pincode) && row.services?.includes(tier));
        }));
        const unavailable = checks.indexOf(false);
        if (unavailable !== -1) {
            return { available: false, reason: 'Shadowfax does not serve the ' + legs[unavailable][3] + ' pincode' };
        }
        if (!includeRate) return { available: true };
        // Shadowfax offers rate quotes only for eligible partner accounts.
        const quote = await this.request('/v1/clients/rate_calculator/', {
            origin_pincode: Number(originPincode),
            destination_pincode: Number(destPincode),
            service: 'forward',
            weight: weightGrams / 1000,
        }).catch(() => null);
        const rate = Number(quote?.shipping_rate) + Number(quote?.gst);
        return {
            available: true,
            rate: quote?.message === 'Success' && quote.shipping_rate != null && quote.gst != null && Number.isFinite(rate) ? rate : null,
        };
    }

    prepareShipment(input) {
        const { seller, deliveryAddress: delivery, originPincode, destPincode } = input;
        const pickup = {
            name: seller?.sellerName,
            contact: phone(seller?.primaryContactNumber || seller?.ownerPhone),
            address_line_1: seller?.location?.addressLine1 || seller?.addressLine1,
            city: seller?.location?.city || seller?.city,
            pincode: Number(originPincode),
        };
        const customer = {
            name: input.customerName || delivery?.fullName || delivery?.name,
            contact: phone(input.customerPhone || delivery?.phone),
            address_line_1: address(delivery?.street, delivery?.additionalDetails),
            city: delivery?.city,
            state: delivery?.state,
            pincode: Number(destPincode),
        };
        if (!pickup.name || pickup.contact.length !== 10 || !pickup.address_line_1 || !pickup.city || !/^[1-9]\d{5}$/.test(originPincode)) {
            throw rejected('Complete the seller pickup address and phone before booking Shadowfax');
        }
        if (!customer.name || customer.contact.length !== 10 || !customer.address_line_1 || !customer.city || !customer.state || !/^[1-9]\d{5}$/.test(destPincode)) {
            throw rejected('Complete the customer delivery address and phone before booking Shadowfax');
        }
        const products = input.items.map((item, index) => ({
            sku_name: item.name,
            sku_id: String(item.sku || item.itemId || index),
            price: Number(item.price),
            additional_details: { quantity: Number(item.quantity) || 1 },
        }));
        const productValue = Number(input.subTotal) || products.reduce((sum, item) => sum + item.price * item.additional_details.quantity, 0);
        if (productValue >= 50_000) throw rejected('This Shadowfax shipment requires e-way bill and GSTIN details');
        const cod = input.paymentMethod === 'cash';
        return {
            order_type: 'marketplace',
            customer_details: customer,
            pickup_details: { ...pickup, pickup_type: 'seller' },
            return_details: { ...pickup, return_type: 'seller' },
            order_details: {
                client_order_id: [input.orderId, input.cancelledAwb].filter(Boolean).join('-'),
                product_value: productValue,
                order_service: this.service,
                payment_mode: cod ? 'cod' : 'prepaid',
                cod_amount: cod ? Number(input.codAmount) : 0,
            },
            product_details: products,
        };
    }

    async createShipment(input, payload = this.prepareShipment(input)) {
        const body = await this.request('/v3/clients/orders/', payload);
        if (body.message === 'Failure' && typeof body.errors === 'string' && !/already|duplicate|exist|replay/i.test(body.errors)) {
            throw rejected('Shadowfax declined this shipment. Check the order details and coverage.');
        }
        const result = body.data;
        if (body.message !== 'Success' || !result?.awb_number) throw new Error('Shadowfax did not confirm an AWB');
        return {
            provider: this.name,
            shipmentId: String(result.id),
            providerOrderId: result.client_order_id,
            awb: result.awb_number,
            courierName: 'Shadowfax',
            etd: result.promised_delivery_date || null,
        };
    }

    async trackShipment(awb) {
        const body = await this.request('/v4/clients/orders/' + encodeURIComponent(awb) + '/track/');
        if (body.message !== 'Success' || !body.order_details) throw new Error('Shadowfax could not find the shipment');
        return {
            awb,
            courierName: 'Shadowfax',
            currentStatus: STATUS[body.order_details.status],
            trackingEvents: (body.tracking_details || []).map((event) => ({
                timestamp: event.created,
                status: STATUS[event.status_id] || event.status,
                location: event.location,
                activity: event.remarks || event.status,
            })),
        };
    }

    async cancelShipment(awb) {
        const body = await this.request('/v3/clients/orders/cancel/', { request_id: awb });
        return { success: body.responseCode === 200 };
    }
}
