import mongoose from 'mongoose';
import crypto from 'crypto';

const refreshTokenSchema = new mongoose.Schema(
    {
        userId: {
            type: mongoose.Schema.Types.ObjectId,
            required: true,
            index: true
        },
        token: {
            type: String,
            required: true,
            unique: true
        },
        device: {
            type: String,
            required: false,
            default: null
        },
        ipAddress: {
            type: String,
            required: false,
            default: null
        },
        expiresAt: {
            type: Date,
            required: true
        },
        /**
         * One id per sign-in. A renewed refresh token (see refreshAccessToken)
         * keeps the id of the token it came from, so logging out removes every
         * token that device has been given, not only the newest.
         */
        sessionId: {
            type: String,
            default: () => crypto.randomUUID(),
            index: true
        },
        /** Set once a newer token has been issued from this one; it is not renewed twice. */
        rotatedAt: {
            type: Date,
            default: null
        }
    },
    {
        collection: 'refresh_tokens',
        timestamps: true
    }
);

// TTL index for automatic expiration
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const RefreshToken = mongoose.model('RefreshToken', refreshTokenSchema);

