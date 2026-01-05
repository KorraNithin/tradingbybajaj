const express = require('express');
const cors = require('cors');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname)); // Serve static files (index.html)

// In-memory data storage
let instruments = [];
let orders = {};
let trades = [];
let portfolio = {};

// Constants
const ORDER_TYPES = ['BUY', 'SELL'];
const ORDER_STYLES = ['MARKET', 'LIMIT'];
const ORDER_STATES = ['NEW', 'PLACED', 'EXECUTED', 'CANCELLED'];
const EXCHANGES = ['NSE', 'BSE'];
const INSTRUMENT_TYPES = ['EQUITY', 'FUTURES', 'OPTIONS'];

// Mock user
const MOCK_USER = 'user123';

// Initialize sample instruments
function initializeInstruments() {
    instruments = [
        {
            symbol: 'RELIANCE',
            exchange: 'NSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 2450.50
        },
        {
            symbol: 'TCS',
            exchange: 'NSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 3650.75
        },
        {
            symbol: 'INFY',
            exchange: 'NSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 1580.25
        },
        {
            symbol: 'HDFCBANK',
            exchange: 'NSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 1625.80
        },
        {
            symbol: 'ICICIBANK',
            exchange: 'NSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 1050.30
        },
        {
            symbol: 'SBIN',
            exchange: 'BSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 625.45
        },
        {
            symbol: 'WIPRO',
            exchange: 'NSE',
            instrumentType: 'EQUITY',
            lastTradedPrice: 445.90
        },
        {
            symbol: 'NIFTY50',
            exchange: 'NSE',
            instrumentType: 'FUTURES',
            lastTradedPrice: 22350.75
        }
    ];
    console.log(`✅ Initialized ${instruments.length} instruments`);
}

// Helper function to execute order
function executeOrder(orderId) {
    const order = orders[orderId];
    
    // Mark order as executed
    order.status = 'EXECUTED';
    order.executedQuantity = order.quantity;
    order.executedAt = new Date().toISOString();
    
    // Create trade record
    const trade = {
        tradeId: uuidv4(),
        orderId: orderId,
        userId: MOCK_USER,
        symbol: order.symbol,
        exchange: order.exchange,
        orderType: order.orderType,
        quantity: order.quantity,
        price: order.price,
        tradeValue: order.quantity * order.price,
        timestamp: new Date().toISOString()
    };
    trades.push(trade);
    
    // Update portfolio
    updatePortfolio(order);
    
    console.log(`✅ Order executed: ${orderId}, Trade created: ${trade.tradeId}`);
}

// Helper function to update portfolio
function updatePortfolio(order) {
    const { symbol, quantity, price, orderType } = order;
    
    if (!portfolio[symbol]) {
        portfolio[symbol] = {
            quantity: 0,
            averagePrice: 0,
            totalCost: 0
        };
    }
    
    const holding = portfolio[symbol];
    
    if (orderType === 'BUY') {
        // Add to portfolio
        const newTotalCost = holding.totalCost + (quantity * price);
        const newQuantity = holding.quantity + quantity;
        holding.averagePrice = newQuantity > 0 ? newTotalCost / newQuantity : 0;
        holding.quantity = newQuantity;
        holding.totalCost = newTotalCost;
    } else {
        // SELL - Reduce from portfolio
        holding.quantity -= quantity;
        if (holding.quantity > 0) {
            holding.totalCost = holding.quantity * holding.averagePrice;
        } else {
            // Remove from portfolio if quantity becomes 0
            delete portfolio[symbol];
        }
    }
    
    console.log(`✅ Portfolio updated for ${symbol}`);
}

// ==================== ROOT ROUTE ====================

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// ==================== HEALTH CHECK ====================

app.get('/api/v1/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'Trading SDK API (Node.js)'
    });
});

// ==================== INSTRUMENT APIs ====================

app.get('/api/v1/instruments', (req, res) => {
    try {
        console.log('📊 Fetching instruments list');
        
        const { exchange, instrumentType } = req.query;
        
        let filteredInstruments = [...instruments];
        
        if (exchange) {
            filteredInstruments = filteredInstruments.filter(
                i => i.exchange === exchange.toUpperCase()
            );
        }
        
        if (instrumentType) {
            filteredInstruments = filteredInstruments.filter(
                i => i.instrumentType === instrumentType.toUpperCase()
            );
        }
        
        console.log(`✅ Returning ${filteredInstruments.length} instruments`);
        res.json({
            status: 'success',
            count: filteredInstruments.length,
            data: filteredInstruments
        });
    } catch (error) {
        console.error('❌ Error fetching instruments:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

// ==================== ORDER MANAGEMENT APIs ====================

app.post('/api/v1/orders', (req, res) => {
    try {
        console.log('📝 Placing new order');
        const data = req.body;
        
        // Validate required fields
        const requiredFields = ['symbol', 'orderType', 'orderStyle', 'quantity'];
        for (const field of requiredFields) {
            if (!data[field]) {
                return res.status(400).json({
                    error: 'Missing Field',
                    message: `Required field missing: ${field}`
                });
            }
        }
        
        // Validate order type
        const orderType = data.orderType.toUpperCase();
        if (!ORDER_TYPES.includes(orderType)) {
            return res.status(400).json({
                error: 'Validation Error',
                message: `Invalid orderType. Must be one of: ${ORDER_TYPES.join(', ')}`
            });
        }
        
        // Validate order style
        const orderStyle = data.orderStyle.toUpperCase();
        if (!ORDER_STYLES.includes(orderStyle)) {
            return res.status(400).json({
                error: 'Validation Error',
                message: `Invalid orderStyle. Must be one of: ${ORDER_STYLES.join(', ')}`
            });
        }
        
        // Validate quantity
        const quantity = data.quantity;
        if (typeof quantity !== 'number' || quantity <= 0) {
            return res.status(400).json({
                error: 'Validation Error',
                message: 'Quantity must be a positive number'
            });
        }
        
        // Validate price for LIMIT orders
        let price = data.price;
        if (orderStyle === 'LIMIT') {
            if (!price) {
                return res.status(400).json({
                    error: 'Validation Error',
                    message: 'Price is mandatory for LIMIT orders'
                });
            }
            if (typeof price !== 'number' || price <= 0) {
                return res.status(400).json({
                    error: 'Validation Error',
                    message: 'Price must be a positive number'
                });
            }
        }
        
        // Validate instrument exists
        const symbol = data.symbol.toUpperCase();
        const instrument = instruments.find(i => i.symbol === symbol);
        if (!instrument) {
            return res.status(400).json({
                error: 'Validation Error',
                message: `Invalid symbol: ${symbol}`
            });
        }
        
        // Generate order ID
        const orderId = uuidv4();
        
        // Create order
        const order = {
            orderId: orderId,
            userId: MOCK_USER,
            symbol: symbol,
            exchange: instrument.exchange,
            orderType: orderType,
            orderStyle: orderStyle,
            quantity: quantity,
            price: orderStyle === 'LIMIT' ? price : instrument.lastTradedPrice,
            status: 'NEW',
            timestamp: new Date().toISOString(),
            executedQuantity: 0
        };
        
        orders[orderId] = order;
        
        // Simulate order execution for MARKET orders
        if (orderStyle === 'MARKET') {
            executeOrder(orderId);
        } else {
            // For LIMIT orders, just mark as PLACED
            order.status = 'PLACED';
        }
        
        console.log(`✅ Order placed successfully: ${orderId}`);
        res.status(201).json({
            status: 'success',
            message: 'Order placed successfully',
            data: order
        });
    } catch (error) {
        console.error('❌ Error placing order:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

app.get('/api/v1/orders/:orderId', (req, res) => {
    try {
        const { orderId } = req.params;
        console.log(`📋 Fetching order status for: ${orderId}`);
        
        if (!orders[orderId]) {
            console.log(`❌ Order not found: ${orderId}`);
            return res.status(404).json({
                status: 'error',
                message: `Order not found: ${orderId}`
            });
        }
        
        const order = orders[orderId];
        console.log(`✅ Order status: ${order.status}`);
        res.json({
            status: 'success',
            data: order
        });
    } catch (error) {
        console.error('❌ Error fetching order:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

app.get('/api/v1/orders', (req, res) => {
    try {
        console.log('📋 Fetching all orders');
        
        const { status } = req.query;
        
        let userOrders = Object.values(orders);
        
        if (status) {
            userOrders = userOrders.filter(o => o.status === status.toUpperCase());
        }
        
        console.log(`✅ Returning ${userOrders.length} orders`);
        res.json({
            status: 'success',
            count: userOrders.length,
            data: userOrders
        });
    } catch (error) {
        console.error('❌ Error fetching orders:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

app.put('/api/v1/orders/:orderId/cancel', (req, res) => {
    try {
        const { orderId } = req.params;
        console.log(`🚫 Cancelling order: ${orderId}`);
        
        if (!orders[orderId]) {
            return res.status(404).json({
                status: 'error',
                message: `Order not found: ${orderId}`
            });
        }
        
        const order = orders[orderId];
        
        if (order.status === 'EXECUTED') {
            return res.status(400).json({
                error: 'Validation Error',
                message: 'Cannot cancel an executed order'
            });
        }
        
        if (order.status === 'CANCELLED') {
            return res.status(400).json({
                error: 'Validation Error',
                message: 'Order is already cancelled'
            });
        }
        
        order.status = 'CANCELLED';
        order.cancelledAt = new Date().toISOString();
        
        console.log(`✅ Order cancelled successfully: ${orderId}`);
        res.json({
            status: 'success',
            message: 'Order cancelled successfully',
            data: order
        });
    } catch (error) {
        console.error('❌ Error cancelling order:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

// ==================== TRADE APIs ====================

app.get('/api/v1/trades', (req, res) => {
    try {
        console.log('📈 Fetching trades');
        
        const { symbol } = req.query;
        
        let userTrades = [...trades];
        
        if (symbol) {
            userTrades = userTrades.filter(t => t.symbol === symbol.toUpperCase());
        }
        
        console.log(`✅ Returning ${userTrades.length} trades`);
        res.json({
            status: 'success',
            count: userTrades.length,
            data: userTrades
        });
    } catch (error) {
        console.error('❌ Error fetching trades:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

// ==================== PORTFOLIO APIs ====================

app.get('/api/v1/portfolio', (req, res) => {
    try {
        console.log('💼 Fetching portfolio');
        
        const portfolioList = [];
        for (const [symbol, holding] of Object.entries(portfolio)) {
            const instrument = instruments.find(i => i.symbol === symbol);
            const currentPrice = instrument ? instrument.lastTradedPrice : 0;
            
            portfolioList.push({
                symbol: symbol,
                quantity: holding.quantity,
                averagePrice: holding.averagePrice,
                currentPrice: currentPrice,
                currentValue: holding.quantity * currentPrice,
                profitLoss: (currentPrice - holding.averagePrice) * holding.quantity
            });
        }
        
        const totalValue = portfolioList.reduce((sum, p) => sum + p.currentValue, 0);
        const totalPL = portfolioList.reduce((sum, p) => sum + p.profitLoss, 0);
        
        console.log(`✅ Returning portfolio with ${portfolioList.length} holdings`);
        res.json({
            status: 'success',
            data: {
                holdings: portfolioList,
                totalValue: totalValue,
                totalProfitLoss: totalPL
            }
        });
    } catch (error) {
        console.error('❌ Error fetching portfolio:', error);
        res.status(500).json({
            error: 'Internal Server Error',
            message: error.message
        });
    }
});

// ==================== ERROR HANDLERS ====================

app.use((req, res) => {
    res.status(404).json({
        status: 'error',
        message: 'Endpoint not found'
    });
});

app.use((err, req, res, next) => {
    console.error('❌ Unexpected error:', err);
    res.status(500).json({
        status: 'error',
        message: 'Internal server error'
    });
});

// ==================== START SERVER ====================

initializeInstruments();

app.listen(PORT, () => {
    console.log('🚀 ========================================');
    console.log('🚀 Trading SDK API Server (Node.js)');
    console.log('🚀 ========================================');
    console.log(`✅ Server running on http://localhost:${PORT}`);
    console.log(`🌐 Frontend: http://localhost:${PORT}`);
    console.log(`📡 API: http://localhost:${PORT}/api/v1/`);
    console.log(`💚 Health: http://localhost:${PORT}/api/v1/health`);
    console.log('🚀 ========================================');
});
