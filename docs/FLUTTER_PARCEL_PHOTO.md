# Parcel photo at handover (proof of delivery) – Flutter delivery app

**From:** web/backend team
**Status:** backend and website done (Dec 2026)

## What changed

When a rider hands over a **Quick** order, the flow is now:

1. Rider reaches the customer.
2. Rider enters the customer's **4-digit OTP**. This step is unchanged.
3. **NEW:** the rider takes a **photo of the parcel**. It is uploaded straight away.
4. For cash or QR orders, the rider collects payment. This step is unchanged.
5. The rider slides to complete. The photo URL is sent with the "complete" call.

**The server now refuses to complete a delivery without the photo.** The error is `400` with this message:

```
Take a photo of the parcel before completing the delivery.
```

Admins can switch the photo requirement off at **Admin → Delivery Cash Limit → "Require parcel photo at handover"**. It is **on** by default.

Admin, seller and customer all see the photo in the order details.

---

## Case A – the handover screen is the website inside the WebView

This is the `DeliveryV2` screen at `/delivery/...`. **Nothing to build.** The new photo step is already in the web page.

The page asks the app for the camera through the **existing** handler, the same one that already works for the pickup bill photo and the profile photo:

```dart
// already registered for the bill photo – just make sure it is there
controller.addJavaScriptHandler(
  handlerName: 'openCamera',
  callback: (args) async {
    // args[0] = { source: 'camera', accept: 'image/*', multiple: false, quality: 0.8 }
    final XFile? shot = await ImagePicker().pickImage(
      source: ImageSource.camera,
      imageQuality: 80,
      maxWidth: 2560,          // keeps uploads small and fast
    );
    if (shot == null) return {'success': false};      // rider cancelled
    final bytes = await shot.readAsBytes();
    return {
      'success': true,
      'base64': base64Encode(bytes),                   // no "data:image/..." prefix
      'mimeType': 'image/jpeg',
      'fileName': shot.name,
    };
  },
);
```

Check that:

- The **back camera** opens. This is a parcel, not a selfie.
- **Cancel** returns `{success: false}` and doesn't throw.
- The camera permission is in place: `NSCameraUsageDescription` on iOS, `CAMERA` on Android.

If the handler is missing or fails, the page falls back to the browser's own camera picker, so riders still have a way in.

**Test:** do a real Quick delivery. After the OTP you should see **"Photo of the parcel"**. Tap it, take a photo, and the **Continue** button turns on.

---

## Case B – the app has its own native handover screen

If the app does the OTP or complete step natively instead of in the WebView, add the photo step there.

### 1. Read the setting (optional but recommended)

```
GET /api/v1/delivery/cash-limit
Authorization: Bearer <rider token>
```

```json
{ "success": true, "data": {
    "deliveryCashLimit": 750,
    "deliveryWithdrawalLimit": 100,
    "deliveryWithdrawalMaxPercent": 10,
    "requireDeliveryPhoto": true
} }
```

If `requireDeliveryPhoto` is `false`, you may skip the photo step. If the call fails, **assume `true`**.

### 2. Upload the photo, after the OTP is verified

```
POST /api/v1/uploads/image?folder=delivery/handover
Authorization: Bearer <rider token>
Content-Type: multipart/form-data
field: file   (the JPEG/PNG/WebP)
```

Response:

```json
{ "success": true, "data": { "url": "https://<site>/uploads/delivery/handover/1734000000000-ab12cd34.webp", ... } }
```

Keep `data.url`. Shrink the image before upload: max side about 2560 px, JPEG quality about 80. Large photos on mobile data time out.

### 3. Send it with "complete"

```
PATCH /api/v1/delivery/orders/{orderId}/complete
Authorization: Bearer <rider token>
Content-Type: application/json

{ "otp": "1234", "deliveryPhotoUrl": "<data.url from step 2>" }
```

Rules on the server:

- Only URLs that **our server** stored, from `/uploads/image`, are accepted. Any other URL counts as "no photo".
- Without a valid photo, while the setting is on, the server returns `400` "Take a photo of the parcel before completing the delivery." Show this message to the rider and send them back to the camera.
- If the complete call fails for another reason (QR not paid, for example), you can resend the same `deliveryPhotoUrl`. No need to take a new photo.

### 4. Don't use the generic status route to deliver

`PATCH /api/v1/delivery/orders/{orderId}/status` with `{"orderStatus": "delivered"}` is now **refused** (`400`). That route skipped the OTP, payment and photo checks, and didn't pay the rider. Always deliver through `/complete`.

---

## Pickup bill photo (bug fixed at the same time)

At pickup, `PATCH /delivery/orders/{orderId}/confirm-pickup` with `{ "billImageUrl": "<uploaded url>" }` was accepted but **never saved**. It is saved now. No app change is needed: keep sending it as before. As with the parcel photo, it must be a URL from our own `/uploads/image`.

## Where the photo shows

| Who | Where |
|---|---|
| Admin | Orders → open an order → "Parcel Photo at Handover" |
| Seller | Order details → "Parcel photo at delivery" |
| Customer | Order tracking, once delivered → "Delivered: photo of your parcel" |

In the API it is `order.deliveryState.deliveryPhotoUrl` plus `order.deliveryState.deliveryPhotoAt` (ISO time). If the **customer or seller apps** show order details natively, add the photo there from those two fields. Only show it when `deliveryPhotoUrl` is not null.
