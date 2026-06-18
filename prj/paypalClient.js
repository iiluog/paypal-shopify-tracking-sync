require('dotenv').config();

/**
 * Thin client over the PayPal REST API.
 * Handles OAuth2 authentication, transaction reporting and shipment tracking.
 */
class PayPalClient {
    constructor() {
        this.clientId = process.env.PAYPAL_CLIENT_ID;
        this.clientSecret = process.env.PAYPAL_CLIENT_SECRET;
        this.baseUrl = process.env.PAYPAL_BASE_URL || 'https://api-m.paypal.com';

        // Carriers natively supported by PayPal. Anything else is sent as OTHER.
        this.carrierMapping = {
            TNT: 'TNT',
            DHL: 'DHL',
            UPS: 'UPS',
            FEDEX: 'FEDEX',
            USPS: 'USPS',
            POSTE_ITALIANE: 'POSTE_ITALIANE',
            SDA: 'SDA',
            GLS: 'GLS',
            BARTOLINI: 'BARTOLINI'
        };
    }

    /**
     * Build a PayPal-compatible date string (RFC 3339 with -0700 offset).
     */
    formatDate(date, isEndOfDay = false) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const time = isEndOfDay ? '23:59:59' : '00:00:00';

        return `${year}-${month}-${day}T${time}-0700`;
    }

    /**
     * Obtain an OAuth2 access token using client credentials.
     */
    async getAccessToken() {
        const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');

        const response = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
            method: 'POST',
            headers: {
                'Authorization': `Basic ${auth}`,
                'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: 'grant_type=client_credentials'
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(`PayPal auth error: ${response.status} - ${JSON.stringify(data)}`);
        }

        return data.access_token;
    }

    /**
     * Fetch PayPal transactions for the last `days` days.
     */
    async getTransactions(accessToken, days = 30) {
        const now = new Date();
        const endDate = this.formatDate(now, true);
        const startDateObj = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
        const startDate = this.formatDate(startDateObj, false);
        console.log(`🔍 Searching transactions from ${startDate} to ${endDate}`);

        const url = `${this.baseUrl}/v1/reporting/transactions?start_date=${startDate}&end_date=${endDate}&fields=all`;

        const response = await fetch(url, {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            }
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(`PayPal API error: ${response.status} - ${JSON.stringify(data)}`);
        }

        console.log(`📊 Found ${data.transaction_details?.length || 0} transactions`);
        return data.transaction_details || [];
    }

    /**
     * Map a Shopify carrier name to a PayPal carrier code.
     */
    resolveCarrier(carrier) {
        if (!carrier) return 'OTHER';
        return this.carrierMapping[carrier.toUpperCase()] || 'OTHER';
    }

    /**
     * Attach shipment tracking information to a PayPal transaction.
     */
    async addTrackingInfo(transactionId, trackingInfo, accessToken) {
        const { trackingCode, carrier, status } = trackingInfo;

        const paypalCarrier = this.resolveCarrier(carrier);

        // Normalize the shipment status to the values PayPal expects.
        let shipmentStatus = 'SHIPPED';
        const normalizedStatus = String(status).toUpperCase();
        if (normalizedStatus === 'DELIVERED') {
            shipmentStatus = 'DELIVERED';
        } else if (normalizedStatus === 'CANCELLED') {
            shipmentStatus = 'CANCELLED';
        }

        const trackingData = {
            transaction_id: transactionId,
            tracking_number: trackingCode,
            status: shipmentStatus,
            carrier: paypalCarrier
        };

        // Keep the original carrier name when it is not natively supported.
        if (paypalCarrier === 'OTHER') {
            trackingData.carrier_name_other = carrier;
        }

        console.log('Sending tracking data to PayPal:', trackingData);

        const response = await fetch(`${this.baseUrl}/v1/shipping/trackers-batch`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ trackers: [trackingData] })
        });

        const responseData = await response.json();

        if (!response.ok) {
            throw new Error(`PayPal API error: ${response.status} - ${JSON.stringify(responseData)}`);
        }

        console.log('✅ Tracking info added to PayPal successfully');
        return responseData;
    }
}

module.exports = PayPalClient;
