const PayPalClient = require('./paypalClient.js');
const ShopifyClient = require('./shopifyClient.js');








async function main() {
    try{
        const paypalClient = new PayPalClient();
        const shopifyClient = new ShopifyClient();

        // Ottenere la chiave di accesso a PayPal
        const accessToken = await paypalClient.getAccessToken();  
        console.log('Access Token:', accessToken);

        //#region OTTENERE LE TRANSAZIONI (PAYPAL -> SHOPIFY)
        // Ottenere le transazioni PayPal
        const transactions = await paypalClient.getTransactions(accessToken);

        const uniqueTransactions = {};
        const mainTransactions = transactions.filter(transaction => {
            const eventCode = transaction.transaction_info.transaction_event_code;
            const transactionId = transaction.transaction_info.transaction_id;
            const hasCustomField = transaction.transaction_info.custom_field === 'Shopify';
            
            // Prendi solo transazioni di tipo T0006 (pagamento ricevuto) con Shopify
            if (eventCode === 'T0006' && hasCustomField && !uniqueTransactions[transactionId]) {
                uniqueTransactions[transactionId] = true;
                return true;
            }
            return false;
        });
        console.log('Main Transactions:', mainTransactions);
        //#endregion

        for (const transaction of mainTransactions) {
            const transactionId = transaction.transaction_info.transaction_id;
            const transactionDate = transaction.transaction_info.transaction_initiation_date;
            console.log('Transaction:', transactionId + ' - ' + transactionDate);
            
            try {
                const order = await shopifyClient.findOrderByPayPalTransaction(transactionId, transactionDate);

                if (!order) {
                    console.log(`⚠️  No order found for transaction ${transactionId}`);
                    continue;
                }
            
                // Ottenere l'ID dell'ordine Shopify
                const orderId = order.id;  
                console.log('Order ID:', orderId);

                const orderTrackingInfo = await shopifyClient.getOrderTrackingInfo(orderId);

                // Controlli di sicurezza per evitare errori
                if (!orderTrackingInfo || !orderTrackingInfo.trackingDetails || orderTrackingInfo.trackingDetails.length === 0) {
                    console.log(`⚠️  No tracking info for order ${order.name}`);
                    continue;
                }

                const trackingDetails = orderTrackingInfo.trackingDetails[0];

                if (!trackingDetails || !trackingDetails.trackingCode || trackingDetails.trackingCode === 'N/A') {
                    console.log(`⚠️  No valid tracking code for order ${order.name}`);
                    continue;
                }

                // Aggiungere le informazioni di spedizione a PayPal
                const trackingInfo = {
                    trackingCode: trackingDetails.trackingCode,
                    carrier: trackingDetails.corriere,
                    status: trackingDetails.status
                };
                console.log('Tracking Info:', trackingInfo);

                const paypalResponse = await paypalClient.addTrackingInfo(transactionId, trackingInfo, accessToken);
                console.log('✅ Successfully synced to PayPal');
                
            } catch (error) {
                console.error(`💥 Error processing ${transactionId}: ${error.message}`);
                continue;
            }
        }
    } catch (error) {
        console.error('Error:', error.message);
        console.error('Stack:', error.stack);
    }
}

//#region DEPRECATED
async function main1() {
    try{
        const paypalClient = new PayPalClient();
        const shopifyClient = new ShopifyClient();

        // Ottenere la chiave di accesso a PayPal
        const accessToken = await paypalClient.getAccessToken();  
        console.log('Access Token:', accessToken);

        // Ottenere le transazioni PayPal
        const transactions = await paypalClient.getTransactions(accessToken);
        // console.log('Transactions:', transactions);

        for (const transaction of transactions) {
            const transactionId = transaction.transaction_info.transaction_id;
            const transactionDate = transaction.transaction_info.transaction_initiation_date;
            // console.log('Transaction ID:', transactionId);
            console.log('Transaction:', transactionId + ' - ' + transactionDate);
        }

        const transactionId = '4TU82708Y4106713R';
        // Ottenere le informazioni () della transazione PayPal
        const transactionDetails = await paypalClient.getTransactionById(transactionId, accessToken);
        const transactionDate = transactionDetails.transaction_details[0].transaction_info.transaction_initiation_date;
        console.log('Transaction Initiation Date:', transactionDate);

        const order = await shopifyClient.findOrderByPayPalTransaction(transactionId, transactionDate);
        
        // Ottenere l'ID dell'ordine Shopify
        const orderId = order.id;  
        console.log('Order ID:', orderId);

        const orderTrackingInfo = await shopifyClient.getOrderTrackingInfo(orderId);

        const trackingDetails = orderTrackingInfo.trackingDetails[0];

        // Aggiungere le informazioni di spedizione a PayPal
        const trackingInfo = {
            trackingCode: trackingDetails.trackingCode,
            carrier: trackingDetails.corriere,
            status: trackingDetails.status
        };
        console.log('Tracking Info:', trackingInfo);

        await paypalClient.addTrackingInfo(transactionId, trackingInfo, accessToken);

    } catch (error) {
        console.error('Error:', error.message);
        console.error('Stack:', error.stack);
    }
}
//#endregion


async function schedule() {
    console.log(`🔍 Sync started at ${new Date().toISOString()}`);
    await main();
    console.log(`✅ Sync completed at ${new Date().toISOString()}`);
}





// main();
schedule();
setInterval(schedule, 24 * 60 * 60 * 1000);