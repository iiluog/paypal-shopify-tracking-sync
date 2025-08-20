require('dotenv').config();








class PayPalClient {
    constructor() {
        this.clientId = process.env.PAYPAL_CLIENT_ID;
        this.clientSecret = process.env.PAYPAL_CLIENT_SECRET;
        this.baseUrl = 'https://api-m.paypal.com';
    }

    formatDate(date, isEndOfDay = false) {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        const time = isEndOfDay ? '23:59:59' : '00:00:00';
        
        return `${year}-${month}-${day}T${time}-0700`;
    }

    // Metodo per ottenere l'access token
    async getAccessToken() {
        try {
            const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');  // Codifica in base64
            const response = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${auth}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: 'grant_type=client_credentials'  // Richiesta di autorizzazione
            });

            const data = await response.json();
            const accessToken = data.access_token;

            return accessToken;
            
        } catch (error) {
            console.error('Error getting access token:', error);
            throw error;
        }
    }

    // Metodo per ottenere le ultime N transazioni PayPal
    async getTransactions(accessToken) {
        try {

            //#region DATE
            const now = new Date();
            const endDate = this.formatDate(now, true);
            const startDateObj = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            const startDate = this.formatDate(startDateObj, false);
            console.log(`🔍 Searching transactions from ${startDate} to ${endDate}`);
            //#endregion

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
                console.error('PayPal API Error:', data);
                throw new Error(`PayPal API error: ${response.status} - ${JSON.stringify(data)}`);
            }

            console.log(`📊 Found ${data.transaction_details?.length || 0} transactions`);
            return data.transaction_details || [];
            
        } catch (error) {
            console.error('Error getting recent transactions:', error);
            throw error;
        }
    }

    // Metodo per aggiungere informazioni di spedizione alla transazione PayPal
    async addTrackingInfo(transactionId, trackingInfo, accessToken) {
        try {
            const { trackingCode, carrier, status } = trackingInfo;
            
            // Determina lo status della spedizione per PayPal
            let shipmentStatus = 'SHIPPED';
            if (status === 'DELIVERED' || status === 'delivered') {
                shipmentStatus = 'DELIVERED';
            } else if (status === 'CANCELLED' || status === 'cancelled') {
                shipmentStatus = 'CANCELLED';
            }

            const trackingData = {
                transaction_id: transactionId,
                tracking_number: trackingCode,
                status: shipmentStatus,
                carrier: carrier
            };

            // Se il corriere non è mappato, aggiungiamo il nome custom
            if (carrier === 'OTHER') {
                trackingData.carrier_name_other = carrier;
            }

            console.log('Sending tracking data to PayPal:', trackingData);

            const response = await fetch(`${this.baseUrl}/v1/shipping/trackers-batch`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    trackers: [trackingData]
                })
            });

            const responseData = await response.json();

            if (!response.ok) {
                console.error('PayPal API Error:', responseData);
                throw new Error(`PayPal API error: ${response.status} - ${JSON.stringify(responseData)}`);
            }

            console.log('✅ Tracking info added to PayPal successfully:', responseData);
            return responseData;

        } catch (error) {
            console.error('Error adding tracking info to PayPal:', error);
            throw error;
        }
    }

    //#region DEPRECATED
    async getTransactionById(transactionId, accessToken) {
        try {

            //#region DATE
            const now = new Date();
            const endDate = this.formatDate(now, true);
            const startDateObj = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            const startDate = this.formatDate(startDateObj, false);
            console.log(`Period: ${startDate} → ${endDate}`);
            //#endregion

            const url = `${this.baseUrl}/v1/reporting/transactions?start_date=${startDate}&end_date=${endDate}&transaction_id=${transactionId}&fields=all`;
            
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            const data = await response.json();

            return data;
            
        } catch (error) {
            console.error('Error getting transaction by ID:', error);
            throw error;
        }
    }

    // Metodo helper per aggiornare lo status di spedizione
    async updateShipmentStatus(transactionId, status, accessToken) {
        try {
            const statusData = {
                transaction_id: transactionId,
                status: status // 'SHIPPED', 'DELIVERED', 'CANCELLED'
            };

            const response = await fetch(`${this.baseUrl}/v1/shipping/trackers-batch`, {
                method: 'PUT',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    trackers: [statusData]
                })
            });

            const responseData = await response.json();

            if (!response.ok) {
                console.error('PayPal Status Update Error:', responseData);
                throw new Error(`PayPal status update error: ${response.status} - ${JSON.stringify(responseData)}`);
            }

            console.log('✅ Shipment status updated in PayPal:', responseData);
            return responseData;

        } catch (error) {
            console.error('Error updating shipment status in PayPal:', error);
            throw error;
        }
    }
    //#endregion
    //#region OLD
    async getAccessToken1() {
        try {
            const auth = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');  // Codifica in base64
            const response = await fetch(`${this.baseUrl}/v1/oauth2/token`, {
                method: 'POST',
                headers: {
                    'Authorization': `Basic ${auth}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: 'grant_type=client_credentials'  // Richiesta di autorizzazione
            });

            const data = await response.json();
            const accessToken = data.access_token;

            return accessToken;

            // if (!response.ok) {
            //     const errorText = await response.text();
            //     throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
            // }

            // const data = await response.json();
            // console.log('PayPal response:', data);

            // return data;
        } catch (error) {
            console.error('Error getting access token:', error);
            throw error;
        }
    }

    async getTransactionById1(transactionId, accessToken) {
        try {

            //#region DATE
            const now = new Date();
            const endDate = this.formatDate(now, true);
            const startDateObj = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
            const startDate = this.formatDate(startDateObj, false);
            console.log(`Period: ${startDate} → ${endDate}`);
            //#endregion

            const url = `${this.baseUrl}/v1/reporting/transactions?start_date=${startDate}&end_date=${endDate}&transaction_id=${transactionId}&fields=all`;
            
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/json'
                }
            });
            
            // if (!response.ok) {
            //     const errorText = await response.text();
            //     throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`);
            // }
            
            const data = await response.json();

            return data;
            
        } catch (error) {
            console.error('Error getting transaction by ID:', error);
            throw error;
        }
    }

    async addTrackingInfo1(transactionId, trackingInfo, accessToken) {
        try {
            const { trackingCode, carrier, status } = trackingInfo;
            
            // Mappa dei corrieri supportati da PayPal
            const carrierMapping = {
                'TNT': 'TNT',
                'DHL': 'DHL',
                'UPS': 'UPS',
                'FEDEX': 'FEDEX',
                'USPS': 'USPS',
                'POSTE_ITALIANE': 'POSTE_ITALIANE',
                'SDA': 'SDA',
                'GLS': 'GLS',
                'BARTOLINI': 'BARTOLINI'
            };

            const paypalCarrier = carrierMapping[carrier.toUpperCase()] || 'OTHER';
            
            // Determina lo status della spedizione per PayPal
            let shipmentStatus = 'SHIPPED';
            if (status === 'DELIVERED' || status === 'delivered') {
                shipmentStatus = 'DELIVERED';
            } else if (status === 'CANCELLED' || status === 'cancelled') {
                shipmentStatus = 'CANCELLED';
            }

            const trackingData = {
                transaction_id: transactionId,
                tracking_number: trackingCode,
                status: shipmentStatus,
                carrier: paypalCarrier
            };

            // Se il corriere non è mappato, aggiungiamo il nome custom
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
                body: JSON.stringify({
                    trackers: [trackingData]
                })
            });

            const responseData = await response.json();

            if (!response.ok) {
                console.error('PayPal API Error:', responseData);
                throw new Error(`PayPal API error: ${response.status} - ${JSON.stringify(responseData)}`);
            }

            console.log('✅ Tracking info added to PayPal successfully:', responseData);
            return responseData;

        } catch (error) {
            console.error('Error adding tracking info to PayPal:', error);
            throw error;
        }
    }
    //#endregion
}




module.exports = PayPalClient;