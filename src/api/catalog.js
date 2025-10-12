// src/api/catalog.js - API Layer per Printful Backend
// Sostituisce il vecchio printify.js (ora in legacy)

const API_BASE_URL = 'http://localhost:5001/api';

/**
 * ========================================
 * 🔌 API FUNCTIONS - CATALOG
 * ========================================
 */

/**
 * Recupera il catalogo prodotti dal backend Printful
 * 
 * @param {number} limit - Numero massimo di prodotti da recuperare (default: 50, max: 100)
 * @returns {Promise<Array>} Array di prodotti con formato unificato
 * @throws {Error} Se la richiesta fallisce
 * 
 * NOTA: I prodotti ritornati possono avere il flag `needsDetails: true`
 * che indica che serve chiamare fetchProductDetail(id) per ottenere
 * le varianti complete (colori, taglie, prezzi dettagliati)
 */
export const fetchCatalog = async (limit = 50) => {
  try {
    const validLimit = Math.min(Math.max(limit, 1), 100);
    const response = await fetch(`${API_BASE_URL}/catalog?limit=${validLimit}`);
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // Backend ritorna { products: [...], pagination: {...}, meta: {...} }
    return data.products || [];
  } catch (error) {
    console.error('Error fetching catalog:', error);
    throw error;
  }
};

/**
 * Cerca prodotti per keyword nel backend Printful
 * 
 * @param {string} query - Termine di ricerca (es. "shirt", "mug")
 * @param {number} limit - Numero massimo di risultati (default: 20, max: 50)
 * @returns {Promise<Array>} Array di prodotti che matchano la query
 * @throws {Error} Se la richiesta fallisce o query è invalida
 * 
 * IMPORTANTE: Usa l'endpoint /search ottimizzato del backend che cerca
 * prima in cache e poi fa fallback su API Printful
 */
export const searchProducts = async (query, limit = 20) => {
  try {
    if (!query || typeof query !== 'string' || query.trim().length === 0) {
      throw new Error('Query parameter is required and must be a non-empty string');
    }
    
    // 🔥 NORMALIZZA: trattini e underscore → spazi
    // "farfalla-cosmica" → "farfalla cosmica"
    const normalizedQuery = query
      .replace(/-/g, ' ')
      .replace(/_/g, ' ')
      .trim();
    
    const sanitizedQuery = normalizedQuery.substring(0, 100);
    const validLimit = Math.min(Math.max(limit, 1), 50);
    
    console.log(`🔍 Searching (normalized): "${sanitizedQuery}" ${query !== normalizedQuery ? `(original: "${query}")` : ''}`);
    
    const response = await fetch(
      `${API_BASE_URL}/catalog/search?q=${encodeURIComponent(sanitizedQuery)}&limit=${validLimit}`
    );
    
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // Backend ritorna { products: [...], search: {...}, meta: {...} }
    return data.products || [];
  } catch (error) {
    console.error('Error searching products:', error);
    throw error;
  }
};

/**
 * Recupera il dettaglio completo di un prodotto con tutte le varianti
 * 
 * @param {string|number} productId - ID del prodotto Printful
 * @returns {Promise<Object>} Oggetto prodotto completo con varianti, colori, taglie
 * @throws {Error} Se la richiesta fallisce o il prodotto non esiste
 * 
 * FORMATO RISPOSTA:
 * {
 *   id: 679,
 *   title: "T-Shirt Name",
 *   price: 1675,  // centesimi
 *   priceFormatted: "16.75",
 *   variants: [
 *     {
 *       id: 17008,
 *       color: "Black",
 *       size: "2XL",
 *       options: ["black", "2xl"],
 *       price: 1675,
 *       inStock: true
 *     }
 *   ],
 *   availableColors: [{id: "black", title: "Black", hex: "#000000"}],
 *   availableSizes: [{id: "2xl", title: "2XL"}],
 *   images: [...]
 * }
 */
export const fetchProductDetail = async (productId) => {
  try {
    if (!productId) {
      throw new Error('Product ID is required');
    }
    
    const response = await fetch(`${API_BASE_URL}/catalog/${productId}`);
    
    if (!response.ok) {
      if (response.status === 404) {
        throw new Error(`Product ${productId} not found`);
      }
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }
    
    const data = await response.json();
    
    // Backend ritorna { product: {...}, meta: {...} }
    return data.product;
  } catch (error) {
    console.error(`Error fetching product detail (${productId}):`, error);
    throw error;
  }
};

/**
 * Recupera un prodotto usando il suo handle/slug (URL-friendly name)
 * 
 * @param {string} handle - Handle del prodotto (es. "unisex-t-shirt-679")
 * @returns {Promise<Object>} Oggetto prodotto
 * @throws {Error} Se il prodotto non viene trovato
 * 
 * NOTA: Questa è una utility che cerca il prodotto per handle
 * Attualmente fa una ricerca e filtra per handle
 */
export const getProductByHandle = async (handle) => {
  try {
    if (!handle || typeof handle !== 'string') {
      throw new Error('Handle is required and must be a string');
    }
    
    // Estrai ID dall'handle se presente (formato: "product-name-123")
    const idMatch = handle.match(/\d+$/);
    if (idMatch) {
      const productId = idMatch[0];
      return await fetchProductDetail(productId);
    }
    
    // Fallback: cerca per nome
    const searchResults = await searchProducts(handle, 5);
    const product = searchResults.find(p => 
      normalize(p.title).includes(normalize(handle))
    );
    
    if (!product) {
      throw new Error(`Product with handle "${handle}" not found`);
    }
    
    // Se il prodotto ha needsDetails, recupera dettagli completi
    if (product.needsDetails) {
      return await fetchProductDetail(product.id);
    }
    
    return product;
  } catch (error) {
    console.error(`Error fetching product by handle (${handle}):`, error);
    throw error;
  }
};

/**
 * ========================================
 * 🛠️ UTILITY FUNCTIONS
 * ========================================
 */

/**
 * Formatta il prezzo da centesimi a stringa formattata con simbolo Euro
 * 
 * @param {number} cents - Prezzo in centesimi (es. 1675)
 * @param {string} currency - Simbolo valuta (default: '€')
 * @returns {string} Prezzo formattato (es. "€16.75")
 * 
 * ESEMPI:
 * formatPrice(1675) → "€16.75"
 * formatPrice(2000) → "€20.00"
 * formatPrice(999)  → "€9.99"
 */
export const formatPrice = (cents, currency = '€') => {
  if (typeof cents !== 'number' || isNaN(cents)) {
    console.warn('formatPrice: invalid input', cents);
    return `${currency}0.00`;
  }
  
  const euros = (cents / 100).toFixed(2);
  return `${currency}${euros}`;
};

/**
 * Normalizza una stringa per confronti case-insensitive
 * Rimuove underscore, trattini, spazi multipli e converte in lowercase
 * 
 * @param {string} text - Testo da normalizzare
 * @returns {string} Testo normalizzato
 * 
 * ESEMPI:
 * normalize("Black_Color") → "black color"
 * normalize("Extra-Large") → "extra large"
 * normalize("  Multiple   Spaces  ") → "multiple spaces"
 */
export const normalize = (text) => {
  if (!text || typeof text !== 'string') return '';
  
  return text
    .toLowerCase()
    .replace(/[_\-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

/**
 * Estrae i colori disponibili da un array di varianti
 * Rimuove duplicati e normalizza i nomi
 * 
 * @param {Array} variants - Array di varianti prodotto
 * @returns {Array<Object>} Array di oggetti colore {id, title, hex}
 * 
 * ESEMPIO INPUT: variants con color: "Black", "Black", "White"
 * ESEMPIO OUTPUT: [{id: "black", title: "Black"}, {id: "white", title: "White"}]
 */
export const extractAvailableColors = (variants) => {
  if (!Array.isArray(variants) || variants.length === 0) {
    return [];
  }
  
  const colorMap = new Map();
  
  variants.forEach(variant => {
    if (variant.color) {
      const colorId = normalize(variant.color);
      if (!colorMap.has(colorId)) {
        colorMap.set(colorId, {
          id: colorId,
          title: variant.color,
          hex: variant.colorHex || null
        });
      }
    }
  });
  
  return Array.from(colorMap.values());
};

/**
 * Estrae le taglie disponibili da un array di varianti
 * Rimuove duplicati e mantiene ordine standard (XS, S, M, L, XL, 2XL, 3XL)
 * 
 * @param {Array} variants - Array di varianti prodotto
 * @returns {Array<Object>} Array di oggetti taglia {id, title}
 * 
 * ESEMPIO: [{id: "m", title: "M"}, {id: "l", title: "L"}, {id: "xl", title: "XL"}]
 */
export const extractAvailableSizes = (variants) => {
  if (!Array.isArray(variants) || variants.length === 0) {
    return [];
  }
  
  const sizeMap = new Map();
  
  variants.forEach(variant => {
    if (variant.size) {
      const sizeId = normalize(variant.size);
      if (!sizeMap.has(sizeId)) {
        sizeMap.set(sizeId, {
          id: sizeId,
          title: variant.size
        });
      }
    }
  });
  
  // Ordine standard taglie
  const sizeOrder = ['xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl'];
  
  const sizes = Array.from(sizeMap.values());
  
  // Ordina secondo ordine standard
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
 * Trova una variante specifica dato colore e taglia
 * 
 * @param {Array} variants - Array di varianti prodotto
 * @param {string} colorId - ID normalizzato del colore (es. "black")
 * @param {string} sizeId - ID normalizzato della taglia (es. "m")
 * @returns {Object|null} Variante trovata o null
 * 
 * NOTA: Usa le options della variante per il match
 * Backend Printful mappa le varianti con: variant.options = [colorId, sizeId]
 */
export const findVariantByOptions = (variants, colorId, sizeId) => {
  if (!Array.isArray(variants) || variants.length === 0) {
    return null;
  }
  
  if (!colorId && !sizeId) {
    return variants[0]; // Ritorna prima variante se nessun filtro
  }
  
  const normalizedColorId = colorId ? normalize(colorId) : null;
  const normalizedSizeId = sizeId ? normalize(sizeId) : null;
  
  return variants.find(variant => {
    // Match usando campo options (formato: ["black", "2xl"])
    if (Array.isArray(variant.options)) {
      const hasColor = !normalizedColorId || 
        variant.options.some(opt => normalize(opt) === normalizedColorId);
      const hasSize = !normalizedSizeId || 
        variant.options.some(opt => normalize(opt) === normalizedSizeId);
      return hasColor && hasSize;
    }
    
    // Fallback: match diretto su campi color/size
    const colorMatch = !normalizedColorId || 
      normalize(variant.color) === normalizedColorId;
    const sizeMatch = !normalizedSizeId || 
      normalize(variant.size) === normalizedSizeId;
    
    return colorMatch && sizeMatch;
  }) || null;
};

/**
 * Filtra varianti per colore specifico
 * 
 * @param {Array} variants - Array di varianti
 * @param {string} colorId - ID colore normalizzato
 * @returns {Array} Varianti che matchano il colore
 */
export const getVariantsByColor = (variants, colorId) => {
  if (!Array.isArray(variants) || !colorId) return [];
  
  const normalizedColorId = normalize(colorId);
  
  return variants.filter(variant => {
    if (Array.isArray(variant.options)) {
      return variant.options.some(opt => normalize(opt) === normalizedColorId);
    }
    return normalize(variant.color) === normalizedColorId;
  });
};

/**
 * Filtra varianti per taglia specifica
 * 
 * @param {Array} variants - Array di varianti
 * @param {string} sizeId - ID taglia normalizzato
 * @returns {Array} Varianti che matchano la taglia
 */
export const getVariantsBySize = (variants, sizeId) => {
  if (!Array.isArray(variants) || !sizeId) return [];
  
  const normalizedSizeId = normalize(sizeId);
  
  return variants.filter(variant => {
    if (Array.isArray(variant.options)) {
      return variant.options.some(opt => normalize(opt) === normalizedSizeId);
    }
    return normalize(variant.size) === normalizedSizeId;
  });
};

/**
 * Verifica se un colore ha almeno una variante disponibile in stock
 * 
 * @param {Array} variants - Array di varianti
 * @param {string} colorId - ID colore normalizzato
 * @returns {boolean} True se almeno una variante del colore è disponibile
 */
export const colorHasStock = (variants, colorId) => {
  const colorVariants = getVariantsByColor(variants, colorId);
  return colorVariants.some(v => v.inStock !== false);
};

/**
 * Ottiene le immagini associate a un colore specifico
 * 
 * @param {Object} product - Oggetto prodotto completo
 * @param {string} colorId - ID colore normalizzato
 * @returns {Array} Array di URL immagini per quel colore
 */
export const getImagesForColor = (product, colorId) => {
  if (!product || !product.images) return [];
  
  const colorVariants = getVariantsByColor(product.variants || [], colorId);
  const variantIds = new Set(colorVariants.map(v => v.id));
  
  // Filtra immagini associate alle varianti di quel colore
  const images = product.images.filter(img => {
    if (Array.isArray(img.variant_ids)) {
      return img.variant_ids.some(id => variantIds.has(id));
    }
    return false;
  });
  
  if (images.length > 0) return images;
  
  // Fallback: ritorna tutte le immagini del prodotto
  return product.images;
};

/**
 * ========================================
 * 🔍 DEBUG UTILITIES
 * ========================================
 */

/**
 * Valida la struttura di un prodotto dal backend
 * Utile per debugging e verificare che il mapper backend funzioni
 * 
 * @param {Object} product - Oggetto prodotto da validare
 * @returns {Object} { valid: boolean, errors: Array<string> }
 */
export const validateProductStructure = (product) => {
  const errors = [];
  
  if (!product || typeof product !== 'object') {
    errors.push('Product must be an object');
    return { valid: false, errors };
  }
  
  // Campi obbligatori
  if (!product.id) errors.push('Missing required field: id');
  if (!product.title) errors.push('Missing required field: title');
  if (typeof product.price !== 'number') errors.push('Price must be a number (cents)');
  
  // Verifica formato varianti se presenti
  if (product.variants) {
    if (!Array.isArray(product.variants)) {
      errors.push('Variants must be an array');
    } else {
      product.variants.forEach((variant, idx) => {
        if (!variant.id) errors.push(`Variant ${idx}: missing id`);
        if (typeof variant.price !== 'number') {
          errors.push(`Variant ${idx}: price must be number (cents)`);
        }
      });
    }
  }
  
  return {
    valid: errors.length === 0,
    errors
  };
};

/**
 * ========================================
 * 🔧 CACHE UTILITIES
 * ========================================
 */

/**
 * Recupera statistiche cache dal backend
 * @returns {Promise<Object>} Stats cache
 */
export const getCacheStats = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/cache/stats`);
    const data = await response.json();
    return data.cache || {};
  } catch (error) {
    console.error('Error fetching cache stats:', error);
    return {};
  }
};

/**
 * Forza il warmup della cache nel backend
 * @returns {Promise<Object>} Risultato operazione
 */
export const warmupCache = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/cache/warmup`, {
      method: 'POST'
    });
    return await response.json();
  } catch (error) {
    console.error('Error warming up cache:', error);
    throw error;
  }
};

/**
 * Pulisce la cache nel backend
 * @returns {Promise<Object>} Risultato operazione
 */
export const clearCache = async () => {
  try {
    const response = await fetch(`${API_BASE_URL}/catalog/cache`, {
      method: 'DELETE'
    });
    return await response.json();
  } catch (error) {
    console.error('Error clearing cache:', error);
    throw error;
  }
};

/**
 * ========================================
 * 📦 EXPORTS DEFAULT (per compatibilità)
 * ========================================
 */

export default {
  // API Functions
  fetchCatalog,
  searchProducts,
  fetchProductDetail,
  getProductByHandle,
  
  // Utilities
  formatPrice,
  normalize,
  extractAvailableColors,
  extractAvailableSizes,
  findVariantByOptions,
  getVariantsByColor,
  getVariantsBySize,
  colorHasStock,
  getImagesForColor,
  
  // Debug
  validateProductStructure,
  
  // Cache
  getCacheStats,
  warmupCache,
  clearCache
};