// backend/utils/printfulMapper.js - AGGIORNATO PER STORE PRODUCTS
const printfulService = require('../services/printfulService');

/**
 * ========================================
 * 💰 PRICE UTILITIES
 * ========================================
 */

/**
 * Parse Printful price string to cents
 * "16.75" → 1675
 */
const parsePrintfulPrice = (priceString) => {
  if (typeof priceString === 'number') return Math.round(priceString * 100);
  if (!priceString || typeof priceString !== 'string') return 0;
  
  const parsed = parseFloat(priceString);
  return isNaN(parsed) ? 0 : Math.round(parsed * 100);
};

/**
 * Format price from cents to string
 * 1675 → "16.75"
 */
const formatPriceForPrintful = (priceCents) => {
  if (typeof priceCents !== 'number' || isNaN(priceCents)) return '0.00';
  return (priceCents / 100).toFixed(2);
};

/**
 * ========================================
 * 🆕 STORE PRODUCTS MAPPING
 * ========================================
 */

/**
 * Map store product (lista) a formato unificato
 * Usato per ProductsGrid
 */
const mapStoreProductToUnified = (storeProduct) => {
  if (!storeProduct) return null;

  // Store product ha solo info base, serve fetch dettaglio per varianti
  return {
    id: storeProduct.id,
    printfulId: storeProduct.id,
    externalId: storeProduct.external_id,
    title: storeProduct.name,
    description: '', // Non disponibile in lista
    thumbnail: storeProduct.thumbnail_url,
    images: storeProduct.thumbnail_url ? [{
      src: storeProduct.thumbnail_url,
      position: 'front'
    }] : [],
    
    // Dati varianti (solo count in lista)
    variantCount: storeProduct.variants || 0,
    syncedCount: storeProduct.synced || 0,
    hasVariants: (storeProduct.variants || 0) > 0,
    
    // Flag per indicare che serve fetch dettaglio
    needsDetails: true,
    
    // Prezzo non disponibile in lista (serve dettaglio)
    price: null,
    priceFormatted: null,
    
    // Status
    isIgnored: storeProduct.is_ignored || false,
    status: storeProduct.synced > 0 ? 'published' : 'draft',
    
    // Metadata
    createdAt: null,
    updatedAt: null
  };
};

/**
 * Map store product (dettaglio completo) a formato unificato
 * Usato per ProductDetailPage
 */
const mapStoreProductDetailToUnified = (storeProductDetail) => {
  if (!storeProductDetail) return null;

  const { sync_product, sync_variants } = storeProductDetail;
  
  if (!sync_product) {
    console.warn('Store product detail missing sync_product');
    return null;
  }

  // Processa varianti
  const variants = Array.isArray(sync_variants) 
    ? sync_variants
        .filter(v => v.synced) // Solo varianti sincronizzate
        .map(mapSyncVariantToUnified)
    : [];

  // Calcola prezzi min/max da varianti
  const prices = variants
    .map(v => v.price)
    .filter(p => p > 0);
  
  const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
  const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;

  // Estrai colori e taglie uniche
  const availableColors = extractColorsFromVariants(variants);
  const availableSizes = extractSizesFromVariants(variants);

  // Estrai immagini
  const images = extractImagesFromVariants(sync_variants);

  return {
    id: sync_product.id,
    printfulId: sync_product.id,
    externalId: sync_product.external_id,
    title: sync_product.name,
    description: '', // Store products non hanno description
    thumbnail: sync_product.thumbnail_url,
    images: images,
    
    // Prezzo
    price: minPrice,
    priceMax: maxPrice,
    priceFormatted: formatPriceForPrintful(minPrice),
    currency: 'EUR',
    
    // Varianti complete
    variants: variants,
    variantCount: variants.length,
    hasVariants: variants.length > 0,
    needsDetails: false,
    
    // Colori e taglie
    availableColors: availableColors,
    availableSizes: availableSizes,
    
    // Metadata
    status: 'published',
    isIgnored: false,
    createdAt: null,
    updatedAt: null
  };
};

/**
 * Map sync_variant (da store product detail) a formato unificato
 */
const mapSyncVariantToUnified = (syncVariant) => {
  if (!syncVariant) return null;

  // Parse name per estrarre colore e taglia
  // Esempio: "Black / M", "White / 2XL", "Navy / L"
  const { color, size } = parseVariantName(syncVariant.name);

  return {
    id: syncVariant.id,
    variantId: syncVariant.variant_id, // ID del catalog variant
    syncProductId: syncVariant.sync_product_id,
    externalId: syncVariant.external_id,
    
    // Nome e descrizione
    name: syncVariant.name,
    title: syncVariant.name,
    
    // Colore e taglia estratti dal name
    color: color,
    size: size,
    options: [normalizeText(color), normalizeText(size)].filter(Boolean),
    
    // Prezzo
    price: parsePrintfulPrice(syncVariant.retail_price),
    priceFormatted: syncVariant.retail_price,
    currency: syncVariant.currency || 'EUR',
    
    // Status
    inStock: true, // Store products sono sempre disponibili
    synced: syncVariant.synced,
    
    // Files/Images
    files: syncVariant.files || [],
    
    // Metadata
    sku: syncVariant.sku || null
  };
};

/**
 * ========================================
 * 🎨 VARIANT UTILITIES
 * ========================================
 */

/**
 * Parse variant name per estrarre colore e taglia
 * "Farfalla Cosmica - Gildan 18500 / Ash / 2XL" → { color: "Ash", size: "2XL" }
 * "Black / M" → { color: "Black", size: "M" }
 */
const parseVariantName = (name) => {
  if (!name || typeof name !== 'string') {
    return { color: '', size: '' };
  }

  // Split by "/" - Printful usa questo formato per separare colore e taglia
  const parts = name.split('/').map(p => p.trim()).filter(Boolean);
  
  if (parts.length >= 2) {
    return {
      color: parts[parts.length - 2],  // ✅ Penultima parte = colore
      size: parts[parts.length - 1]    // ✅ Ultima parte = taglia
    };
  }
  
  // Fallback: tutto come color
  return {
    color: name.trim(),
    size: ''
  };
};

/**
 * Estrae colori unici dalle varianti
 */
const extractColorsFromVariants = (variants) => {
  if (!Array.isArray(variants)) return [];
  
  const colorMap = new Map();
  
  variants.forEach(v => {
    if (v.color) {
      const colorId = normalizeText(v.color);
      if (!colorMap.has(colorId)) {
        colorMap.set(colorId, {
          id: colorId,
          title: v.color,
          hex: getColorHex(v.color)
        });
      }
    }
  });
  
  return Array.from(colorMap.values());
};

/**
 * Estrae taglie uniche dalle varianti
 */
const extractSizesFromVariants = (variants) => {
  if (!Array.isArray(variants)) return [];
  
  const sizeMap = new Map();
  
  variants.forEach(v => {
    if (v.size) {
      const sizeId = normalizeText(v.size);
      if (!sizeMap.has(sizeId)) {
        sizeMap.set(sizeId, {
          id: sizeId,
          title: v.size
        });
      }
    }
  });
  
  // Ordina per taglia standard
  const sizeOrder = ['xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl'];
  const sizes = Array.from(sizeMap.values());
  
  sizes.sort((a, b) => {
    const indexA = sizeOrder.indexOf(a.id);
    const indexB = sizeOrder.indexOf(b.id);
    if (indexA === -1 && indexB === -1) return 0;
    if (indexA === -1) return 1;
    if (indexB === -1) return -1;
    return indexA - indexB;
  });
  
  return sizes;
};

/**
 * Estrae immagini dalle varianti
 */
const extractImagesFromVariants = (syncVariants) => {
  if (!Array.isArray(syncVariants)) return [];
  
  const images = [];
  const seenUrls = new Set();
  
  syncVariants.forEach(variant => {
    if (Array.isArray(variant.files)) {
      variant.files.forEach(file => {
        if (file.preview_url && !seenUrls.has(file.preview_url)) {
          images.push({
            src: file.preview_url,
            type: file.type || 'preview',
            position: file.type || 'front',
            variant_ids: [variant.id]
          });
          seenUrls.add(file.preview_url);
        }
      });
    }
  });
  
  return images;
};

/**
 * ========================================
 * 🛠️ TEXT UTILITIES
 * ========================================
 */

/**
 * Normalizza testo
 */
const normalizeText = (text) => {
  if (!text || typeof text !== 'string') return '';
  return text
    .toLowerCase()
    .replace(/[_\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Get hex color da nome
 */
const getColorHex = (colorName) => {
  if (!colorName) return '#CCCCCC';
  
  const colorMap = {
    'white': '#FFFFFF',
    'black': '#000000',
    'navy': '#001f3f',
    'gray': '#808080',
    'grey': '#808080',
    'red': '#FF4136',
    'blue': '#0074D9',
    'green': '#2ECC40',
    'yellow': '#FFDC00',
    'orange': '#FF851B',
    'purple': '#B10DC9',
    'pink': '#F012BE',
    'brown': '#8B4513',
    'beige': '#F5F5DC',
    'maroon': '#85144b'
  };
  
  const normalized = normalizeText(colorName);
  return colorMap[normalized] || '#CCCCCC';
};

/**
 * ========================================
 * 📦 CATALOG MAPPING (legacy support)
 * ========================================
 */

/**
 * Map catalog product a formato unificato (se serve)
 */
const mapCatalogProductToUnified = (catalogProduct) => {
  if (!catalogProduct) return null;

  return {
    id: catalogProduct.id,
    printfulId: catalogProduct.id,
    title: catalogProduct.title,
    description: catalogProduct.description || '',
    type: catalogProduct.type,
    typeName: catalogProduct.type_name,
    brand: catalogProduct.brand,
    model: catalogProduct.model,
    thumbnail: catalogProduct.image,
    images: catalogProduct.image ? [{
      src: catalogProduct.image,
      position: 'front'
    }] : [],
    
    hasVariants: (catalogProduct.variant_count || 0) > 0,
    variantCount: catalogProduct.variant_count || 0,
    needsDetails: true,
    
    price: null,
    priceFormatted: null,
    
    status: 'catalog'
  };
};

/**
 * ========================================
 * 🔄 ORDERS MAPPING (manteniamo)
 * ========================================
 */

const mapOnlyOneOrderToPrintful = (order) => {
  // TODO: implementare quando serve
  return order;
};

/**
 * ========================================
 * 📤 EXPORTS
 * ========================================
 */

module.exports = {
  // Price utilities
  parsePrintfulPrice,
  formatPriceForPrintful,
  
  // Store products mapping
  mapStoreProductToUnified,
  mapStoreProductDetailToUnified,
  mapSyncVariantToUnified,
  
  // Variant utilities
  parseVariantName,
  extractColorsFromVariants,
  extractSizesFromVariants,
  extractImagesFromVariants,
  
  // Catalog mapping (legacy)
  mapCatalogProductToUnified,
  
  // Orders
  mapOnlyOneOrderToPrintful,
  
  // Text utilities
  normalizeText,
  getColorHex
};