// backend/server.js - VERSIONE PRINTFUL CON MOCKUP SYSTEM
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cron = require('node-cron');

// Services - PRINTFUL
const cacheService = require('./services/cacheService');
const printfulService = require('./services/printfulService');

// Models
const MockupCache = require('./models/MockupCache');

const app = express();
const PORT = process.env.PORT || 5001;

// Middleware
app.use(helmet());
app.use(cors({
  origin: [
    'http://localhost:3000',  // Create React App
    'http://localhost:5173',  // Vite
    process.env.FRONTEND_URL
  ].filter(Boolean),
  credentials: true
}));
app.use(express.json());

// Logging middleware
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
  next();
});

// Routes
app.use('/api/catalog', require('./routes/catalog'));
app.use('/api/webhooks', require('./routes/webhooks'));
app.use('/api/queues', require('./routes/queues'));
app.use('/api/cart', require('./routes/cart'));

// Health check aggiornato con info Printful e Mockup
app.get('/health', async (req, res) => {
  try {
    const cacheStats = cacheService.getStats();
    
    // Health check Printful
    const printfulHealth = await printfulService.healthCheck();
    
    // Importa database per health check
    const database = require('./models/database');
    const dbHealth = await database.healthCheck();
    
    // Stats mockup cache
    let mockupStats = null;
    try {
      mockupStats = await MockupCache.getStats();
    } catch (error) {
      console.warn('⚠️ Mockup stats not available:', error.message);
    }
    
    res.json({ 
      status: 'OK', 
      service: 'OnlyOne Backend Gateway',
      printful: printfulHealth,
      cache: {
        enabled: true,
        catalogCached: cacheStats.hasCatalog,
        cacheSize: cacheStats.size,
        isWarmingUp: cacheStats.isWarmingUp
      },
      mockups: mockupStats ? {
        total: mockupStats.total,
        valid: mockupStats.valid,
        expired: mockupStats.expired
      } : null,
      database: dbHealth,
      features: {
        catalog: true,
        cart: true,
        mockups: true,      // NEW
        checkout: false,   // Future
        orders: false      // Future
      },
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV
    });
    
  } catch (error) {
    res.status(503).json({
      status: 'ERROR',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Endpoint stats completo
app.get('/api/stats', async (req, res) => {
  try {
    const database = require('./models/database');
    const cartService = require('./services/cartService');
    
    const [dbStats, cartStats, cacheStats, rateLimitStats, mockupStats] = await Promise.all([
      database.getStats(),
      cartService.getCartStats(),
      Promise.resolve(cacheService.getStats()),
      Promise.resolve(printfulService.getRateLimitStats()),
      MockupCache.getStats().catch(() => null)
    ]);
    
    res.json({
      success: true,
      data: {
        database: dbStats,
        cart: cartStats,
        cache: cacheStats,
        mockups: mockupStats,
        printful: {
          rateLimit: rateLimitStats
        }
      },
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('❌ Stats endpoint error:', error);
    res.status(500).json({
      success: false,
      error: 'Failed to get stats',
      message: error.message
    });
  }
});

// Endpoint manutenzione
app.post('/api/maintenance', async (req, res) => {
  try {
    const database = require('./models/database');
    const cartService = require('./services/cartService');
    
    console.log('🧹 Starting system maintenance...');
    
    const [dbCleanup, cartMaintenance, mockupCleanup] = await Promise.all([
      database.cleanup(30), // Pulisci record > 30 giorni
      cartService.performMaintenance(),
      MockupCache.deleteExpired().catch(() => 0)
    ]);
    
    const result = {
      database: dbCleanup,
      cart: cartMaintenance,
      mockups: { deleted: mockupCleanup },
      timestamp: new Date().toISOString()
    };
    
    console.log('✅ System maintenance completed:', result);
    
    res.json({
      success: true,
      message: 'System maintenance completed successfully',
      data: result
    });
    
  } catch (error) {
    console.error('❌ Maintenance error:', error);
    res.status(500).json({
      success: false,
      error: 'Maintenance failed',
      message: error.message
    });
  }
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ error: 'Endpoint not found' });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  res.status(500).json({ 
    error: 'Internal server error',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Something went wrong'
  });
});

// Funzione di inizializzazione
async function initializeServer() {
  try {
    console.log('\n🔧 Initializing server components...\n');
    
    // 1. Inizializza modello Cart (crea tabelle se non esistono)
    try {
      const Cart = require('./models/Cart');
      console.log('✅ Cart model initialized');
    } catch (error) {
      console.error('⚠️ Cart model initialization failed:', error.message);
    }
    
    // 2. Inizializza tabella mockup_cache
    try {
      await MockupCache.init();
      console.log('✅ Mockup cache table initialized');
      
      // Pulizia iniziale mockup scaduti
      const deleted = await MockupCache.deleteExpired();
      if (deleted > 0) {
        console.log(`🗑️ Pulizia iniziale: ${deleted} mockup scaduti eliminati`);
      }
    } catch (error) {
      console.error('⚠️ Mockup cache initialization failed:', error.message);
    }
    
    // 3. Avvia cache warmup in background con Printful
    console.log('\n🔥 Starting cache warmup with Printful...');
    cacheService.warmupCache(printfulService).then(() => {
      console.log('✅ Cache warmup completed (Printful)');
    }).catch(error => {
      console.error('⚠️ Cache warmup failed:', error.message);
    });
    
  } catch (error) {
    console.error('❌ Server initialization error:', error);
  }
}

const server = app.listen(PORT, async () => {
  console.log(`🚀 OnlyOne Backend Gateway running on port ${PORT}`);
  console.log(`📋 Health check: http://localhost:${PORT}/health`);
  console.log(`🎯 API Catalog: http://localhost:${PORT}/api/catalog`);
  console.log(`🔍 Search API: http://localhost:${PORT}/api/catalog/search`);
  console.log(`📊 Cache Stats: http://localhost:${PORT}/api/catalog/cache/stats`);
  console.log(`🛒 Cart API: http://localhost:${PORT}/api/cart`);
  console.log(`📸 Mockups API: http://localhost:${PORT}/api/catalog/products/:id/mockups`);
  console.log(`📊 Mockup Stats: http://localhost:${PORT}/api/catalog/mockups/stats`);
  console.log(`📊 Stats API: http://localhost:${PORT}/api/stats`);
  console.log(`🧹 Maintenance: http://localhost:${PORT}/api/maintenance`);
  
  console.log('\n🔧 Provider: PRINTFUL');
  console.log(`   Store ID: ${process.env.PRINTFUL_STORE_ID}`);
  
  // Inizializza componenti server
  await initializeServer();
  
  // Schedula pulizia automatica cache mockup ogni 6 ore
  cron.schedule('0 */6 * * *', async () => {
    console.log('\n🧹 Avvio pulizia automatica cache mockup...');
    try {
      const deleted = await MockupCache.deleteExpired();
      console.log(`✅ Pulizia completata: ${deleted} mockup scaduti eliminati\n`);
    } catch (error) {
      console.error('❌ Errore pulizia automatica mockup:', error);
    }
  });
  
  console.log('\n✅ Server ready and listening for requests\n');
});

// Graceful shutdown
process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

async function gracefulShutdown(signal) {
  console.log(`\n🔄 Received ${signal}. Starting graceful shutdown...`);
  
  server.close(() => {
    console.log('✅ Server closed');
    process.exit(0);
  });
  
  // Force close dopo 10 secondi
  setTimeout(() => {
    console.error('⚠️ Forced shutdown after timeout');
    process.exit(1);
  }, 10000);
}

module.exports = app;