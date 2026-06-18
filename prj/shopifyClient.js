require('dotenv').config();

/**
 * Thin client over the Shopify Admin GraphQL API.
 * Used to match PayPal transactions to Shopify orders and read their tracking data.
 */
class ShopifyClient {
    constructor() {
        this.shopName = process.env.SHOPIFY_SHOP_NAME;
        this.accessToken = process.env.SHOPIFY_ACCESS_TOKEN;
        this.apiVersion = process.env.SHOPIFY_API_VERSION;
        this.baseUrl = `https://${this.shopName}.myshopify.com/admin/api/${this.apiVersion}/graphql.json`;
    }

    /**
     * Execute a GraphQL query against the Shopify Admin API.
     */
    async queryGraphQL(query, variables = {}) {
        const response = await fetch(this.baseUrl, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Shopify-Access-Token': this.accessToken
            },
            body: JSON.stringify({ query, variables })
        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(`Shopify API error: ${response.status} - ${JSON.stringify(data)}`);
        }

        if (data.errors) {
            throw new Error(`Shopify GraphQL error: ${JSON.stringify(data.errors)}`);
        }

        return data;
    }

    /**
     * Find the Shopify order tied to a PayPal transaction.
     * Orders are scanned starting from the transaction date (newest first); the PayPal
     * transaction id is matched against the gateway authorization code (or the raw receipt).
     */
    async findOrderByPayPalTransaction(transactionId, transactionDate) {
        console.log(`Searching order by PayPal transaction: ${transactionId}, ${transactionDate}`);

        const searchDate = new Date(transactionDate).toISOString();

        const query = `
            query findOrderByTransactionWithDate($createdAtQuery: String!) {
                orders(first: 250, sortKey: CREATED_AT, reverse: true, query: $createdAtQuery) {
                    edges {
                        node {
                            id
                            name
                            email
                            totalPriceSet {
                                shopMoney { amount currencyCode }
                            }
                            createdAt
                            displayFinancialStatus
                            transactions(first: 10) {
                                id
                                gateway
                                authorizationCode
                                receiptJson
                                amountSet {
                                    shopMoney { amount currencyCode }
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

        const result = await this.queryGraphQL(query, variables);

        for (const edge of result.data.orders.edges) {
            const order = edge.node;

            for (const transaction of order.transactions) {
                // The PayPal transaction id is stored in the authorization code...
                if (transaction.authorizationCode === transactionId) {
                    return order;
                }
                // ...or, as a fallback, inside the raw receipt payload.
                if (transaction.receiptJson && transaction.receiptJson.includes(transactionId)) {
                    return order;
                }
            }
        }

        return null;
    }

    /**
     * Read the tracking details (number, carrier, status) for a given order.
     */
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

        const result = await this.queryGraphQL(query, { id: orderId });

        if (!result.data || !result.data.order) {
            return null;
        }

        const order = result.data.order;

        const trackingData = {
            orderId: order.id,
            orderName: order.name,
            orderStatus: order.displayFulfillmentStatus,
            trackingDetails: []
        };

        for (const fulfillment of order.fulfillments || []) {
            trackingData.trackingDetails.push({
                trackingCode: fulfillment.trackingInfo?.[0]?.number || 'N/A',
                corriere: fulfillment.trackingInfo?.[0]?.company || 'N/A',
                status: fulfillment.displayStatus || fulfillment.status
            });
        }

        return trackingData;
    }
}

module.exports = ShopifyClient;
