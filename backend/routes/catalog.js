// backend/routes/catalog.js - AGGIORNATO CON MOCKUP ROUTES
const express = require('express');
const router = express.Router();
const printfulService = require('../services/printfulService');
const printfulMapper = require('../utils/printfulMapper');
const cacheService = require('../services/cacheService');
const mockupGeneratorService = require('../services/mockupGeneratorService');
const MockupCache = require('../models/MockupCache');

/**
 * GET /api/catalog/search?q=query&limit=10
 * Ricerca prodotti store per query
 */
router.get('/search', async (req, res) => {
  try {
    const query = req.query.q;
    const limit = Math.min(parseInt(req.query.limit) || 10, 50);
    
    console.log(`🔍 Store product search: "${query}", limit=${limit}`);
    
    // Validazione
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      return res.status(400).json({
        error: 'Invalid search query',
        message: 'Query parameter "q" is required',
        timestamp: new Date().toISOString()
      });
    }

    const sanitizedQuery = query.trim().substring(0, 100);

    // Cerca nei prodotti store
    const searchResult = await printfulService.searchStoreProducts(sanitizedQuery, limit);
    
    // Mappa risultati
    const mappedProducts = searchResult.products.map(product => 
      printfulMapper.mapStoreProductToUnified(product)
    ).filter(Boolean);
    
    console.log(`✅ Search found: ${mappedProducts.length} products`);

    res.json({
      products: mappedProducts,
      search: {
        query: sanitizedQuery,
        strategy: 'store_products',
        totalMatches: searchResult.paging?.total || mappedProducts.length,
        resultsReturned: mappedProducts.length,
        fromCache: false
      },
      meta: {
        timestamp: new Date().toISOString(),
        source: 'printful_store',
        endpoint: 'store-search'
      }
    });
    
  } catch (error) {
    console.error('❌ Search error:', error);
    
    res.status(500).json({
      error: 'Search failed',
      message: error.message,
      query: req.query.q,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/catalog?page=1&limit=50
 * Lista prodotti store con paginazione
 */
router.get('/', async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 50, 100);
    
    console.log(`📦 Store products request - page: ${page}, limit: ${limit}`);
    
    // Fetch da Printful store
    const offset = (page - 1) * limit;
    const storeData = await printfulService.getStoreProducts({ 
      limit, 
      offset,
      status: 'synced' // Solo prodotti pubblicati
    });
    
    // Mappa prodotti
    const mappedProducts = storeData.products.map(product => 
      printfulMapper.mapStoreProductToUnified(product)
    ).filter(Boolean);
    
    const response = {
      products: mappedProducts,
      pagination: {
        currentPage: page,
        lastPage: Math.ceil((storeData.paging.total || 0) / limit),
        total: storeData.paging.total || 0,
        hasMore: (offset + mappedProducts.length) < (storeData.paging.total || 0)
      },
      meta: {
        timestamp: new Date().toISOString(),
        source: 'printful_store',
        count: mappedProducts.length
      }
    };
    
    console.log(`✅ Catalog response: ${mappedProducts.length} products`);
    res.json(response);
    
  } catch (error) {
    console.error('❌ Catalog error:', error);
    res.status(500).json({
      error: 'Failed to fetch catalog',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/catalog/:id
 * Dettaglio prodotto store con tutte le varianti
 */
router.get('/:id', async (req, res) => {
  try {
    const productId = req.params.id;
    console.log(`🔍 Fetching store product detail: ${productId}`);

    // Fetch dettaglio completo da Printful
    const storeProduct = await printfulService.getStoreProduct(productId);
    
    // Mappa a formato unificato
    const productDetail = printfulMapper.mapStoreProductDetailToUnified(storeProduct);

    if (!productDetail) {
      return res.status(404).json({
        error: 'Product not found',
        productId: productId,
        timestamp: new Date().toISOString()
      });
    }

    console.log(`✅ Product detail: ${productDetail.title}`);
    console.log(`   Variants: ${productDetail.variants.length}`);
    console.log(`   Colors: ${productDetail.availableColors.length}`);
    console.log(`   Sizes: ${productDetail.availableSizes.length}`);
    
    res.json({
      product: productDetail,
      meta: {
        timestamp: new Date().toISOString(),
        source: 'printful_store'
      }
    });
    
  } catch (error) {
    console.error(`❌ Product detail error (${req.params.id}):`, error);
    
    if (error.message.includes('404') || error.response?.status === 404) {
      res.status(404).json({
        error: 'Product not found',
        productId: req.params.id,
        timestamp: new Date().toISOString()
      });
    } else {
      res.status(500).json({
        error: 'Failed to fetch product detail',
        message: error.message,
        productId: req.params.id,
        timestamp: new Date().toISOString()
      });
    }
  }
});

/**
 * GET /api/catalog/cache/stats
 * Statistiche cache (mantenuto per compatibilità)
 */
router.get('/cache/stats', (req, res) => {
  const stats = cacheService.getStats();
  
  res.json({
    cache: stats,
    status: 'OK',
    timestamp: new Date().toISOString()
  });
});

/**
 * POST /api/catalog/cache/warmup
 * Warm-up cache (opzionale per store products)
 */
router.post('/cache/warmup', async (req, res) => {
  try {
    console.log('🔥 Manual cache warmup requested');
    
    // Carica primi prodotti in cache
    const storeData = await printfulService.getStoreProducts({ limit: 100 });
    const mappedProducts = storeData.products.map(p => 
      printfulMapper.mapStoreProductToUnified(p)
    ).filter(Boolean);
    
    // Opzionale: salva in cache
    // cacheService.set('store_products', mappedProducts);
    
    res.json({
      message: 'Cache warmup completed',
      productsLoaded: mappedProducts.length,
      status: 'success',
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    console.error('❌ Warmup error:', error);
    res.status(500).json({
      error: 'Warmup failed',
      message: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * DELETE /api/catalog/cache
 * Pulisci cache
 */
router.delete('/cache', (req, res) => {
  cacheService.clear();
  
  res.json({
    message: 'Cache cleared successfully',
    status: 'cleared',
    timestamp: new Date().toISOString()
  });
});

/**
 * GET /api/catalog/health
 * Health check con info Printful
 */
router.get('/health', async (req, res) => {
  try {
    const health = await printfulService.healthCheck();
    const cacheStats = cacheService.getStats();
    const rateLimit = printfulService.getRateLimitStats();
    
    if (health.connected) {
      res.json({
        status: 'OK',
        printful: health,
        cache: cacheStats,
        rateLimit: rateLimit,
        message: 'Service healthy'
      });
    } else {
      res.status(503).json({
        status: 'ERROR',
        printful: health,
        cache: cacheStats,
        message: 'Printful connection failed'
      });
    }
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      error: error.message,
      message: 'Health check failed'
    });
  }
});

// ============================================
// MOCKUP ROUTES - NUOVE
// ============================================

/**
 * GET /api/catalog/products/:id/mockups
 * Recupera mockup cachati per un prodotto
 */
router.get('/products/:id/mockups', async (req, res) => {
  try {
    const { id } = req.params;
    const { color, forceRegenerate } = req.query;

    console.log(`📸 Richiesta mockup per prodotto: ${id}${color ? `, colore: ${color}` : ''}`);

    // Se richiesta rigenerazione forzata, invalida cache
    if (forceRegenerate === 'true') {
      await mockupGeneratorService.invalidateCache(id, color);
    }

    // Recupera mockup dalla cache
    const mockups = await mockupGeneratorService.getMockups(id, color);

    if (mockups.length === 0) {
      return res.json({
        success: true,
        cached: false,
        mockups: [],
        message: 'Nessun mockup in cache. Usa POST /mockups/generate-sync per crearli.'
      });
    }

    // Raggruppa mockup per tipo/categoria
    const grouped = mockups.reduce((acc, mockup) => {
      const key = mockup.option_group || 'default';
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(mockup);
      return acc;
    }, {});

    console.log(`✅ Trovati ${mockups.length} mockup in cache`);

    res.json({
      success: true,
      cached: true,
      count: mockups.length,
      mockups,
      grouped,
      expiresAt: mockups[0]?.expires_at,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Errore recupero mockup:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * POST /api/catalog/products/:id/mockups/generate-sync
 * Genera mockup e attende completamento (30-60s)
 */
router.post('/products/:id/mockups/generate-sync', async (req, res) => {
  try {
    const { id } = req.params;
    const { color, optionGroups, options } = req.body;

    console.log(`🎨 Generazione mockup per prodotto: ${id}${color ? `, colore: ${color}` : ''}`);

    // Recupera prodotto usando il tuo service esistente
    const product = await printfulService.getStoreProduct(id);
    
    if (!product) {
      return res.status(404).json({
        success: false,
        error: 'Prodotto non trovato',
        timestamp: new Date().toISOString()
      });
    }

    const printfulProductId = product.sync_product.id;
    let variants = product.sync_variants;

    // Filtra per colore se specificato
    if (color) {
      variants = variants.filter(v => 
        (v.color && v.color.toLowerCase() === color.toLowerCase()) ||
        (v.name && v.name.toLowerCase().includes(color.toLowerCase()))
      );

      if (variants.length === 0) {
        return res.status(400).json({
          success: false,
          error: `Nessuna variante trovata per il colore: ${color}`,
          timestamp: new Date().toISOString()
        });
      }
    }

    const files = product.sync_product.files || [];
    
    if (files.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'Nessun design disponibile per questo prodotto',
        timestamp: new Date().toISOString()
      });
    }

    console.log(`⏳ Generazione in corso per ${variants.length} varianti...`);

    // Genera e attendi completamento
    const mockups = await mockupGeneratorService.generateAndCacheMockups(
      id,
      printfulProductId,
      variants,
      files,
      optionGroups,
      options
    );

    console.log(`✅ Generazione completata: ${mockups.length} mockup creati`);

    res.json({
      success: true,
      status: 'completed',
      count: mockups.length,
      mockups,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error('❌ Errore generazione mockup:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * DELETE /api/catalog/products/:id/mockups
 * Elimina mockup dalla cache
 */
router.delete('/products/:id/mockups', async (req, res) => {
  try {
    const { id } = req.params;
    const { color } = req.query;

    console.log(`🗑️ Eliminazione cache mockup: ${id}${color ? `, colore: ${color}` : ''}`);

    await mockupGeneratorService.invalidateCache(id, color);

    res.json({
      success: true,
      message: `Cache mockup eliminata per prodotto ${id}${color ? ` - colore ${color}` : ''}`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Errore eliminazione cache:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * GET /api/catalog/mockups/stats
 * Statistiche cache mockup
 */
router.get('/mockups/stats', async (req, res) => {
  try {
    const stats = await MockupCache.getStats();
    
    console.log(`📊 Stats mockup: ${stats.total} totali, ${stats.valid} validi`);

    res.json({
      success: true,
      stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Errore recupero statistiche:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

/**
 * POST /api/catalog/mockups/cleanup
 * Pulisci mockup scaduti
 */
router.post('/mockups/cleanup', async (req, res) => {
  try {
    console.log('🧹 Pulizia mockup scaduti...');
    
    const deleted = await MockupCache.deleteExpired();
    
    console.log(`✅ Pulizia completata: ${deleted} mockup eliminati`);

    res.json({
      success: true,
      deleted,
      message: `${deleted} mockup scaduti eliminati`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('❌ Errore pulizia cache:', error);
    res.status(500).json({
      success: false,
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

module.exports = router;