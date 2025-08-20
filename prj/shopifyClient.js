require('dotenv').config();








class ShopifyClient {
    constructor() {
        this.shopName = process.env.SHOPIFY_SHOP_NAME;
        this.accessToken = process.env.SHOPIFY_ACCESS_TOKEN;
        this.apiVersion = process.env.SHOPIFY_API_VERSION;
        this.baseUrl = `https://${this.shopName}.myshopify.com/admin/api/${this.apiVersion}/graphql.json`;
    }


    async queryGraphQL(query, variables = {}) {
        try {
            const response = await fetch(this.baseUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Shopify-Access-Token': this.accessToken
                },
                body: JSON.stringify({
                    query: query,
                    variables: variables
                })
            });

            const data = await response.json();

            return data;

        } catch (error) {
            console.error('Error executing GraphQL query:', error);
            throw error;
        }
    }

    // Metodo per cercare un ordine tramite transazione PayPal (con ID e data)
    async findOrderByPayPalTransaction(transactionId, transactionDate) {
        console.log(`Searching order by PayPal transaction: ${transactionId}, ${transactionDate}`);

        const searchDate = new Date(transactionDate).toISOString();  // data in formato ISO

        const query = `
            query findOrderByTransactionWithDate($createdAtQuery: String!) {
                orders(first: 250, sortKey: CREATED_AT, reverse: true, query: $createdAtQuery) {
                    edges {
                        node {
                            id
                            name
                            email
                            totalPriceSet {
                                shopMoney {
                                    amount
                                    currencyCode
                                }
                            }
                            createdAt
                            displayFinancialStatus
                            transactions(first: 10) {
                                id
                                gateway
                                authorizationCode
                                receiptJson
                                amountSet {
                                    shopMoney {
                                        amount
                                        currencyCode
                                    }
                                }
                                kind
                                status
                                test
                                processedAt
                            }
                        }
                    }
                }
            }
        `;

        const variables = { createdAtQuery: `created_at:<${searchDate}` };

        try {
            const result = await this.queryGraphQL(query, variables);
            
            // Cerca l'ID transazione nelle transazioni di pagamento
            for (const edge of result.data.orders.edges) {
                const order = edge.node;
                
                for (const transaction of order.transactions) {
                    // L'ID PayPal è nel campo 'authorizationCode'
                    if (transaction.authorizationCode === transactionId) {
                        return order;
                    }
                    // Controllo alternativo nel receiptJson
                    if (transaction.receiptJson && transaction.receiptJson.includes(transactionId)) {
                        return order;
                    }
                }
            }

            return null;

        } catch (error) {
            console.error('Error searching for order by PayPal transaction:', error);
            throw error;
        }
    }

    // Metodo specifico per ottenere solo i dati di tracking
    async getOrderTrackingInfo(orderId) {
        const query = `
            query getOrderTracking($id: ID!) {
                order(id: $id) {
                    id
                    name
                    displayFulfillmentStatus
                    fulfillments(first: 10) {
                        id
                        status
                        displayStatus
                        trackingInfo {
                            number
                            company
                        }
                    }
                }
            }
        `;

        try {
            const result = await this.queryGraphQL(query, { id: orderId });
            
            if (result.data && result.data.order) {
                const order = result.data.order;
                
                const trackingData = {
                    orderId: order.id,
                    orderName: order.name,
                    orderStatus: order.displayFulfillmentStatus,
                    trackingDetails: []
                };
                
                if (order.fulfillments && order.fulfillments.length > 0) {
                    order.fulfillments.forEach((fulfillment) => {
                        const tracking = {
                            trackingCode: fulfillment.trackingInfo?.[0]?.number || 'N/A',
                            corriere: fulfillment.trackingInfo?.[0]?.company || 'N/A',
                            status: fulfillment.displayStatus || fulfillment.status
                        };
                        
                        trackingData.trackingDetails.push(tracking);
                    });
                }
                
                return trackingData;
            }
            
            return null;
            
        } catch (error) {
            console.error('Error getting tracking info:', error);
            throw error;
        }
    }

    //#region OLD
    async queryGraphQL1(query, variables = {}) {
        try {
            const response = await fetch(this.baseUrl, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-Shopify-Access-Token': this.accessToken
                },
                body: JSON.stringify({
                    query: query,
                    variables: variables
                })
            });

            // if (!response.ok) {
            //     throw new Error(`HTTP error! status: ${response.status}`);
            // }

            const data = await response.json();
            
            // if (data.errors) {
            //     throw new Error(`GraphQL errors: ${JSON.stringify(data.errors)}`);
            // }

            return data;
        } catch (error) {
            console.error('Error executing GraphQL query:', error);
            throw error;
        }
    }

    async findOrderByPayPalTransaction1(transactionId, transactionDate) {
        console.log(`🔍 Cercando ordine con transazione PayPal: ${transactionId} - ${transactionDate}`);

        const searchDate = new Date(transactionDate);
        const searchDateISO = searchDate.toISOString();

        const query = `
            query findOrderByTransactionWithDate($createdAtQuery: String!) {
                orders(first: 250, sortKey: CREATED_AT, reverse: true, query: $createdAtQuery) {
                    edges {
                        node {
                            id
                            name
                            email
                            totalPriceSet {
                                shopMoney {
                                    amount
                                    currencyCode
                                }
                            }
                            createdAt
                            displayFinancialStatus
                            transactions(first: 10) {
                                id
                                gateway
                                authorizationCode
                                receiptJson
                                amountSet {
                                    shopMoney {
                                        amount
                                        currencyCode
                                    }
                                }
                                kind
                                status
                                test
                                processedAt
                            }
                        }
                    }
                }
            }
        `;

        const variables = { createdAtQuery: `created_at:<${searchDateISO}` };

        try {
            const result = await this.queryGraphQL(query, variables);
            
            // Cerca l'ID transazione nelle transazioni di pagamento
            for (const edge of result.data.orders.edges) {
                const order = edge.node;
                
                for (const transaction of order.transactions) {
                    // L'ID PayPal è nel campo 'authorizationCode'
                    if (transaction.authorizationCode === transactionId) {
                        
                        console.log(`✅ Ordine trovato: ${order.name}`);
                        console.log(`💳 Gateway: ${transaction.gateway}`);
                        console.log(`🔑 Authorization: ${transaction.authorizationCode}`);
                        console.log(`💰 Importo: ${transaction.amountSet.shopMoney.amount} ${transaction.amountSet.shopMoney.currencyCode}`);
                        console.log(`📅 Data transazione: ${transaction.processedAt}`);
                        
                        return {
                            ...order,
                            matchingTransaction: transaction
                        };
                    }
                    
                    // Controllo alternativo nel receiptJson
                    if (transaction.receiptJson && transaction.receiptJson.includes(transactionId)) {
                        
                        console.log(`✅ Ordine trovato (da receipt): ${order.name}`);
                        console.log(`💳 Transaction ID trovato nel receipt`);
                        
                        return {
                            ...order,
                            matchingTransaction: transaction
                        };
                    }
                }
            }

            console.log(`❌ Nessun ordine trovato per la transazione: ${transactionId}`);
            return null;

        } catch (error) {
            console.error('Error searching for order by PayPal transaction:', error);
            throw error;
        }
    }

    async getOrderTrackingInfo1(orderId) {
        const query = `
            query getOrderTracking($id: ID!) {
                order(id: $id) {
                    id
                    name
                    displayFulfillmentStatus
                    fulfillments(first: 10) {
                        id
                        status
                        displayStatus
                        trackingCompany
                        trackingNumber
                        trackingUrls
                        updatedAt
                        createdAt
                        deliveredAt
                        estimatedDeliveryAt
                        inTransitAt
                        outForDeliveryAt
                        service {
                            serviceName
                            shippingMethods
                        }
                        trackingInfo {
                            company
                            number
                            url
                        }
                        location {
                            address1
                            city
                            province
                            country
                        }
                    }
                }
            }
        `;

        try {
            const result = await this.queryGraphQL(query, { id: orderId });
            
            if (result.data && result.data.order) {
                const order = result.data.order;
                
                console.log(`📦 Tracking info per ordine ${order.name}:`);
                console.log(`📊 Status fulfillment: ${order.displayFulfillmentStatus}`);
                
                const trackingData = {
                    orderId: order.id,
                    orderName: order.name,
                    fulfillmentStatus: order.displayFulfillmentStatus,
                    trackingDetails: []
                };
                
                if (order.fulfillments && order.fulfillments.length > 0) {
                    order.fulfillments.forEach((fulfillment, index) => {
                        const tracking = {
                            fulfillmentId: fulfillment.id,
                            status: fulfillment.displayStatus || fulfillment.status,
                            corriere: fulfillment.trackingCompany || fulfillment.trackingInfo?.company || 'N/A',
                            trackingCode: fulfillment.trackingNumber || fulfillment.trackingInfo?.number || 'N/A',
                            trackingUrl: fulfillment.trackingUrls?.[0] || fulfillment.trackingInfo?.url || 'N/A',
                            serviceName: fulfillment.service?.serviceName || 'N/A',
                            createdAt: fulfillment.createdAt,
                            updatedAt: fulfillment.updatedAt,
                            deliveredAt: fulfillment.deliveredAt,
                            estimatedDeliveryAt: fulfillment.estimatedDeliveryAt,
                            inTransitAt: fulfillment.inTransitAt,
                            outForDeliveryAt: fulfillment.outForDeliveryAt
                        };
                        
                        trackingData.trackingDetails.push(tracking);
                        
                        console.log(`  📋 Spedizione ${index + 1}:`);
                        console.log(`     🏷️  Status: ${tracking.status}`);
                        console.log(`     🚚 Corriere: ${tracking.corriere}`);
                        console.log(`     📋 Tracking: ${tracking.trackingCode}`);
                        console.log(`     🔗 URL: ${tracking.trackingUrl}`);
                        console.log(`     📅 Creato: ${tracking.createdAt}`);
                        if (tracking.deliveredAt) {
                            console.log(`     ✅ Consegnato: ${tracking.deliveredAt}`);
                        }
                        if (tracking.inTransitAt) {
                            console.log(`     🚛 In transito: ${tracking.inTransitAt}`);
                        }
                    });
                } else {
                    console.log(`     ❌ Nessuna spedizione trovata`);
                }
                
                return trackingData;
            }
            
            return null;
        } catch (error) {
            console.error('Error getting tracking info:', error);
            throw error;
        }
    }

    async getOrderTrackingInfo2(orderId) {
        const query = `
            query getOrderTracking($id: ID!) {
                order(id: $id) {
                    id
                    name
                    displayFulfillmentStatus
                    fulfillments(first: 10) {
                        id
                        status
                        displayStatus
                        createdAt
                        updatedAt
                        deliveredAt
                        estimatedDeliveryAt
                        inTransitAt
                        trackingInfo {
                            number
                            url
                            company
                        }
                        service {
                            serviceName
                        }
                        location {
                            id
                            name
                        }
                    }
                }
            }
        `;

        try {
            const result = await this.queryGraphQL(query, { id: orderId });
            
            console.log('Full GraphQL response:', JSON.stringify(result, null, 2)); // Debug completo
            
            if (result.data && result.data.order) {
                const order = result.data.order;
                
                console.log(`📦 Tracking info per ordine ${order.name}:`);
                console.log(`📊 Status fulfillment: ${order.displayFulfillmentStatus}`);
                
                const trackingData = {
                    orderId: order.id,
                    orderName: order.name,
                    fulfillmentStatus: order.displayFulfillmentStatus,
                    trackingDetails: []
                };
                
                if (order.fulfillments && order.fulfillments.length > 0) {
                    order.fulfillments.forEach((fulfillment, index) => {
                        console.log(`Raw fulfillment ${index + 1}:`, JSON.stringify(fulfillment, null, 2)); // Debug
                        
                        const tracking = {
                            fulfillmentId: fulfillment.id,
                            status: fulfillment.displayStatus || fulfillment.status,
                            corriere: fulfillment.trackingInfo?.[0]?.company || 'N/A',
                            trackingCode: fulfillment.trackingInfo?.[0]?.number || 'N/A',
                            trackingUrl: fulfillment.trackingInfo?.[0]?.url || 'N/A',
                            serviceName: fulfillment.service?.serviceName || 'N/A',
                            createdAt: fulfillment.createdAt,
                            updatedAt: fulfillment.updatedAt,
                            deliveredAt: fulfillment.deliveredAt,
                            estimatedDeliveryAt: fulfillment.estimatedDeliveryAt,
                            inTransitAt: fulfillment.inTransitAt,
                            locationName: fulfillment.location?.name || 'N/A'
                        };
                        
                        trackingData.trackingDetails.push(tracking);
                        
                        console.log(`  📋 Spedizione ${index + 1}:`);
                        console.log(`     🏷️  Status: ${tracking.status}`);
                        console.log(`     🚚 Corriere: ${tracking.corriere}`);
                        console.log(`     📋 Tracking: ${tracking.trackingCode}`);
                        console.log(`     🔗 URL: ${tracking.trackingUrl}`);
                        console.log(`     📅 Creato: ${tracking.createdAt}`);
                        if (tracking.deliveredAt) {
                            console.log(`     ✅ Consegnato: ${tracking.deliveredAt}`);
                        }
                        if (tracking.inTransitAt) {
                            console.log(`     🚛 In transito: ${tracking.inTransitAt}`);
                        }
                    });
                } else {
                    console.log(`     ❌ Nessuna spedizione trovata`);
                }
                
                return trackingData;
            }
            
            return null;
        } catch (error) {
            console.error('Error getting tracking info:', error);
            throw error;
        }
    }
    //#endregion
}




module.exports = ShopifyClient;