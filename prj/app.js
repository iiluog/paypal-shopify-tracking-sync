const PayPalClient = require('./paypalClient.js');
const ShopifyClient = require('./shopifyClient.js');

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000; // once per day

/**
 * Sync shipment tracking from Shopify to PayPal.
 *
 * Flow:
 *   1. Authenticate against PayPal.
 *   2. Pull recent PayPal transactions and keep the Shopify payments.
 *   3. For each one, find the matching Shopify order and read its tracking.
 *   4. Push the tracking number back to the PayPal transaction.
 */
async function sync() {
    const paypalClient = new PayPalClient();
    const shopifyClient = new ShopifyClient();

    const accessToken = await paypalClient.getAccessToken();
    const transactions = await paypalClient.getTransactions(accessToken);

    // Keep only completed Shopify payments (T0006), deduplicated by transaction id.
    const seen = new Set();
    const mainTransactions = transactions.filter((transaction) => {
        const { transaction_event_code: eventCode, transaction_id: id, custom_field: customField } =
            transaction.transaction_info;

        if (eventCode === 'T0006' && customField === 'Shopify' && !seen.has(id)) {
            seen.add(id);
            return true;
        }
        return false;
    });
    console.log(`📦 ${mainTransactions.length} Shopify transactions to process`);

    for (const transaction of mainTransactions) {
        const transactionId = transaction.transaction_info.transaction_id;
        const transactionDate = transaction.transaction_info.transaction_initiation_date;
        console.log(`\nProcessing transaction ${transactionId} (${transactionDate})`);

        try {
            const order = await shopifyClient.findOrderByPayPalTransaction(transactionId, transactionDate);
            if (!order) {
                console.log(`⚠️  No order found for transaction ${transactionId}`);
                continue;
            }
            console.log(`Order found: ${order.name} (${order.id})`);

            const orderTrackingInfo = await shopifyClient.getOrderTrackingInfo(order.id);
            const trackingDetails = orderTrackingInfo?.trackingDetails?.[0];

            if (!trackingDetails || !trackingDetails.trackingCode || trackingDetails.trackingCode === 'N/A') {
                console.log(`⚠️  No valid tracking code for order ${order.name}`);
                continue;
            }

            const trackingInfo = {
                trackingCode: trackingDetails.trackingCode,
                carrier: trackingDetails.corriere,
                status: trackingDetails.status
            };
            console.log('Tracking info:', trackingInfo);

            await paypalClient.addTrackingInfo(transactionId, trackingInfo, accessToken);
            console.log('✅ Successfully synced to PayPal');
        } catch (error) {
            console.error(`💥 Error processing ${transactionId}: ${error.message}`);
        }
    }
}

async function schedule() {
    console.log(`🔍 Sync started at ${new Date().toISOString()}`);
    try {
        await sync();
        console.log(`✅ Sync completed at ${new Date().toISOString()}`);
    } catch (error) {
        console.error(`💥 Sync failed: ${error.message}`);
    }
}

schedule();
setInterval(schedule, SYNC_INTERVAL_MS);
