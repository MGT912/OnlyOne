// src/pages/ProductsPage/components/ProductDetailPage.jsx
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, ShoppingCart } from 'lucide-react';
import { useFavoritesContext } from '../../../contexts/FavoritesContext';
import { useCart } from '../../../hooks/useCart';
import './ProductDetailPage.css';
import CheckoutDrawer from '../../CartPage/components/CheckoutDrawer';
import MockupGallery from './MockupGallery';

const ProductDetailPage = () => {
  const { graphicName } = useParams();
  const navigate = useNavigate();
  const { toggleFavorite, isFavorite } = useFavoritesContext();
  
  const { 
    addFromProductDetail, 
    hasItem, 
    loading: cartLoading,
    error: cartError,
    clearError,
    count: cartCount
  } = useCart();

  // States principali
  const [loading, setLoading] = useState(true);
  const [showCheckoutDrawer, setShowCheckoutDrawer] = useState(false);
  const [error, setError] = useState(null);
  const [productModels, setProductModels] = useState({}); // {tshirt, sweatshirt, hoodie, hat, beanie}
  const [availableTypes, setAvailableTypes] = useState([]); // ['tshirt', 'sweatshirt', ...]
  
  // Stati di selezione
  const [selectedType, setSelectedType] = useState('tshirt');
  const [selectedColorId, setSelectedColorId] = useState(null);
  const [selectedSizeId, setSelectedSizeId] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [currentImages, setCurrentImages] = useState([]);


  // Stati mockup
  const [mockups, setMockups] = useState([]);
  const [mockupsLoading, setMockupsLoading] = useState(false);
  const [mockupsError, setMockupsError] = useState(null);
  const [hasMockups, setHasMockups] = useState(false);

  const API_BASE_URL = 'http://localhost:5001/api';

  // PRODUCT TYPE MAPPING - 5 TIPI
  const PRODUCT_TYPES = {
    tshirt: { label: 'T-shirt', models: ['Gildan 5000', 'T-Shirt'] },
    sweatshirt: { label: 'Felpa', models: ['Gildan 18000', 'Sweatshirt'] },
    hoodie: { label: 'Felpa con Cappuccio', models: ['Gildan 18500', 'Hoodie'] },
    hat: { label: 'Cappello', models: ['Yupoong 6089M', 'Cap', 'Hat'] },
    beanie: { label: 'Beanie', models: ['AS Colour 1120', 'Beanie'] }
  };

  // Color mapping
  const colorMapping = {
  // BIANCHI
  'White': '#FFFFFF',
  'Arctic White': '#FFFFFF',
  'Natural': '#F5F5DC',
  'Cream': '#FFFDD0',
  
  // NERI
  'Black': '#000000',
  'Jet Black': '#000000',
  
  // GRIGI
  'Grey': '#808080',
  'Gray': '#808080',
  'Heather Grey': '#999999',
  'Sport Grey': '#8B8B8B',
  'Dark Heather': '#3C3C3C',
  'Graphite Heather': '#404040',
  'Charcoal': '#36454F',
  'Asphalt': '#2F4F4F',
  'Ash': '#B2BEB5',
  'Ice Grey': '#D3D3D3',
  'Light Grey': '#D3D3D3',
  'Silver': '#C0C0C0',
  'Dark Chocolate': '#32251F',
  
  // BLU
  'Blue': '#0000FF',
  'Navy': '#0F1522',
  'Oxford Navy': '#000080',
  'Royal Blue': '#4169E1',
  'Sky Blue': '#87CEEB',
  'Light Blue': '#ADD8E6',
  'Sapphire': '#0F52BA',
  'Tropical Blue': '#00B4D8',
  'Carolina Blue': '#56A0D3',
  'Indigo Blue': '#35516D',
  
  // VERDI
  'Green': '#008000',
  'Kelly Green': '#4CBB17',
  'Forest Green': '#228B22',
  'Bottle Green': '#006A4E',
  'Military Green': '#4B5320',
  'Olive': '#808000',
  'Irish Green': '#009A44',
  'Lime': '#BFFF00',
  'Kiwi': '#8EE53F',
  
  // ROSSI E ROSA
  'Red': '#FF0000',
  'Fire Red': '#FF0000',
  'Burgundy': '#800020',
  'Cardinal': '#C41E3A',
  'Pink': '#FFC0CB',
  'Light Pink': '#FFB6C1',
  'Hot Pink': '#FF69B4',
  'Heliconia': '#E935C1',
  'Maroon': '#4E0F27',
  
  // ARANCIONI E GIALLI
  'Orange': '#E24D29',
  'Gold': '#FFD700',
  'Yellow': '#FFFF00',
  'Daisy': '#FEE715',
  
  // MARRONI
  'Brown': '#A52A2A',
  'Hot Chocolate': '#D2691E',
  'Tan': '#D2B48C',
  'Sand': '#C2B280',
  
  // VIOLA
  'Purple': '#800080',
  'Violet': '#8F00FF',
  
  // MILITARY/CAMO
  'Military': '#544B3D'
};


  // --- UTILITY FUNCTIONS ---
  const normalize = (s) => s.toLowerCase().replace(/[_\-]/g, ' ').replace(/\s+/g, ' ').trim();
  
  // 🔥 FIX: Converte URL slug in search query (trattini → spazi)
  const slugToSearchQuery = (slug) => {
    return slug.replace(/[-_]/g, ' ').trim();
  };
  
  const getGraphicWords = (graphicName) => {
    return normalize(graphicName)
      .split(' ')
      .filter(w => w.length > 2 && !['la','le','il','delle','degli','del','di','da','in','con','per','tra','fra'].includes(w));
  };

  const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');

  const isSizeLabel = (s) => /\b(XXS|XS|S|M|L|XL|2XL|3XL|4XL|5XL|One Size|Taglia Unica|Unica)\b/i.test(String(s || ''));

  const splitVariantTitle = (title) => {
  if (typeof title !== 'string') return { color: null, size: null };
  
  const parts = title.split(/\s*\/\s*/).map(p => p.trim()).filter(Boolean);
  
  // Formato Printful: "Nome Prodotto / Colore / Taglia"
  if (parts.length >= 3) {
    return { 
      color: parts[1],  // Seconda parte = Colore
      size: parts[2]    // Terza parte = Taglia
    };
  }
  
  // Fallback per altri formati
  if (parts.length === 2) {
    return { color: parts[0], size: parts[1] };
  }
  
  return { color: parts[0] || null, size: null };
};

  // 🔥 NUOVA FUNZIONE: Riconosce il tipo di prodotto dal titolo
  const getProductType = (title = '') => {
    const normalized = normalize(title);
    console.log('🔍 getProductType - Input title:', title);
    console.log('🔍 getProductType - Normalized:', normalized);
    
    // Controlla prima i modelli specifici
    for (const [type, config] of Object.entries(PRODUCT_TYPES)) {
      if (config.models.some(model => normalized.includes(normalize(model)))) {
        console.log('✅ getProductType - Found type:', type, 'via model match');
        return type;
      }
    }
    
    // Fallback su parole chiave
    if (/(hoodie|cappuccio|hooded)/i.test(normalized)) {
      console.log('✅ getProductType - Found type: hoodie via keyword');
      return 'hoodie';
    }
    if (/(sweatshirt|felpa)(?!.*hoodie)/i.test(normalized)) {
      console.log('✅ getProductType - Found type: sweatshirt via keyword');
      return 'sweatshirt';
    }
    if (/(cap|hat|cappello|trucker)/i.test(normalized)) {
      console.log('✅ getProductType - Found type: hat via keyword');
      return 'hat';
    }
    if (/beanie/i.test(normalized)) {
      console.log('✅ getProductType - Found type: beanie via keyword');
      return 'beanie';
    }
    if (/(t[\s\-]?shirt|tshirt)/i.test(normalized)) {
      console.log('✅ getProductType - Found type: tshirt via keyword');
      return 'tshirt';
    }
    
    console.log('❌ getProductType - No type match, returning "other"');
    return 'other';
  };

  const getColorHex = (colorName) => colorMapping[colorName] || '#CCCCCC';

  const formatPrice = (price) => (price / 100).toFixed(2);

  const getCleanTitle = (graphicName) => {
    return normalize(graphicName)
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1))
      .join(' ');
  };

  // --- API CALLS ---
  const searchProducts = async (searchQuery) => {
    try {
      const query = encodeURIComponent(searchQuery.trim());
      const url = `${API_BASE_URL}/catalog/search?q=${query}&limit=20&fast=true`;
      
      console.log('🌐 API Call:', url);
      console.log('🌐 Searching for:', searchQuery);
      console.log('🌐 Encoded query:', query);
      
      const response = await fetch(url);
      
      console.log('🌐 Response status:', response.status);
      console.log('🌐 Response ok:', response.ok);
      
      if (!response.ok) {
        console.error('❌ API Error:', response.status, response.statusText);
        throw new Error(`Search failed: ${response.status} ${response.statusText}`);
      }
      
      const data = await response.json();
      
      console.log('🌐 API Response data:', data);
      console.log('🌐 Products count:', data.products?.length || 0);
      console.log('🌐 Search metadata:', data.search);
      
      if (data.products && data.products.length > 0) {
        console.log('🌐 First product:', data.products[0]);
        console.log('🌐 First product title:', data.products[0].title);
      }
      
      return data.products || [];
      
    } catch (error) {
      console.error('❌ Search products error:', error);
      console.error('❌ Error details:', error.message);
      console.error('❌ Error stack:', error.stack);
      throw error;
    }
  };

  // 🔥 NUOVA FUNZIONE: Ottiene dettagli completi del prodotto con varianti
  const fetchProductDetail = async (productId) => {
    try {
      console.log('📥 Fetching full product details for ID:', productId);
      const url = `${API_BASE_URL}/catalog/${productId}`;
      
      const response = await fetch(url);
      
      if (!response.ok) {
        console.error('❌ Product detail fetch failed:', response.status);
        throw new Error(`Failed to fetch product ${productId}`);
      }
      
      const data = await response.json();
      
      console.log('✅ Product detail fetched:', data.product?.title);
      console.log('✅ Variants:', data.product?.variants?.length || 0);
      console.log('✅ Images:', data.product?.images?.length || 0);
      
      return data.product;
      
    } catch (error) {
      console.error('❌ Error fetching product detail:', productId, error);
      throw error;
    }
  };

  // --- DATA PROCESSING ---
  const processSearchResults = async (searchResults) => {
    const searchQuery = slugToSearchQuery(graphicName);
    console.log('📦 Processing', searchResults.length, 'products for', searchQuery);
    console.log('📦 Full search results:', searchResults);

    const models = {};
    const foundTypes = [];

    for (const product of searchResults) {
      console.log('---');
      console.log('📦 Processing product:', product.title);
      console.log('📦 Product ID:', product.id);
      
      const type = getProductType(product.title);
      console.log('📦 Detected type:', type);
      
      if (type !== 'other' && !models[type]) {
        console.log('✅ Adding', type, 'to models');
        
        // 🔥 FETCH DETTAGLI COMPLETI CON VARIANTI
        try {
          const fullProduct = await fetchProductDetail(product.id);
          models[type] = processProductModel(fullProduct);
          foundTypes.push(type);
          console.log('✅ Found types so far:', foundTypes);
        } catch (error) {
          console.error('❌ Failed to fetch details for', product.title, error);
          // Salta questo prodotto se fallisce
        }
      } else if (type === 'other') {
        console.log('⚠️ Skipping product - type is "other"');
      } else if (models[type]) {
        console.log('⚠️ Skipping product - type', type, 'already exists');
      }
      
      // Continua finché non hai tutti i 5 tipi o finisci i prodotti
      if (foundTypes.length === 5) {
        console.log('🎉 Found all 5 types, stopping search');
        break;
      }
    }

    console.log('✅ Final types found:', foundTypes);
    console.log('✅ Final models:', Object.keys(models));
    return { models, availableTypes: foundTypes };
  };

  const processProductModel = (product) => {
    console.log('🔧 ========================================');
    console.log('🔧 Processing product model:', product.title);
    console.log('🔧 Product ID:', product.id);
    console.log('🔍 RAW PRODUCT DATA:', JSON.stringify(product, null, 2));
    console.log('🔍 VARIANTS:', product.variants);
    console.log('🔍 OPTIONS:', product.options);
    console.log('🔍 FIRST VARIANT:', product.variants[0]);
    
    const variants = Array.isArray(product?.variants) ? product.variants : [];
    const rawOpts = Array.isArray(product?.options) ? product.options : [];

    console.log('🔧 Variants count:', variants.length);
    console.log('🔧 Raw options count:', rawOpts.length);
    if (rawOpts.length > 0) {
      console.log('🔧 Raw options:', rawOpts.map(o => o.name));
    }

    let colorOptionIndex = rawOpts.findIndex(opt => 
      typeof opt?.name === 'string' && /color|colour|colore/i.test(opt.name)
    );
    let sizeOptionIndex = rawOpts.findIndex(opt => 
      typeof opt?.name === 'string' && /size|sizes|taglia|taglie/i.test(opt.name)
    );

    console.log('🔧 Color option index:', colorOptionIndex);
    console.log('🔧 Size option index:', sizeOptionIndex);

    let availableColors = [];
    let availableSizes = [];

    if (colorOptionIndex === -1 || sizeOptionIndex === -1 || rawOpts.length === 0) {
      console.log('🔧 Options not found or empty, reconstructing from variants...');
      
      // Ricostruzione da varianti
      const colorMap = new Map();
      const sizeMap = new Map();

      for (const v of variants) {
        const { color, size } = splitVariantTitle(v.title);
        const hasOptArray = Array.isArray(v.options) && v.options.length >= 2;

        const cId = hasOptArray ? v.options[0] : slug(color || 'color');
        const sId = hasOptArray ? v.options[1] : slug(size || 'size');

        if (color && !colorMap.has(cId)) {
          console.log('🔧 Found color:', color, 'with ID:', cId);
          colorMap.set(cId, { id: cId, title: color });
        }
        if (size && !sizeMap.has(sId)) {
          console.log('🔧 Found size:', size, 'with ID:', sId);
          sizeMap.set(sId, { id: sId, title: size });
        }
      }

      availableColors = Array.from(colorMap.values());
      availableSizes = Array.from(sizeMap.values());

      colorOptionIndex = 0;
      sizeOptionIndex = 1;
      
      console.log('🔧 Reconstructed colors:', availableColors.length);
      console.log('🔧 Reconstructed sizes:', availableSizes.length);
    } else {
      availableColors = rawOpts[colorOptionIndex]?.values || [];
      availableSizes = rawOpts[sizeOptionIndex]?.values || [];
      
      console.log('🔧 Using native colors:', availableColors.length);
      console.log('🔧 Using native sizes:', availableSizes.length);
    }

    console.log('🔧 Final colors:', availableColors.map(c => c.title));
    console.log('🔧 Final sizes:', availableSizes.map(s => s.title));
    console.log('🔧 ========================================');

    return {
      ...product,
      colorOptionIndex,
      sizeOptionIndex,
      availableColors,
      availableSizes,
    };
  };

  // 🔥 NUOVA FUNZIONE: Ottiene tutte le varianti di un colore specifico
  const getVariantsByColor = (model, colorId) => {
    if (!model || !model.variants) return [];
    
    return model.variants.filter(variant => {
      if (!variant.options || variant.options.length < 2) return false;
      const variantColorId = variant.options[model.colorOptionIndex];
      return variantColorId === colorId;
    });
  };

  // 🔥 NUOVA FUNZIONE: Trova variante per colore+taglia
  const findVariantByColorSize = (model, colorId, sizeId) => {
    if (!model || !model.variants) return null;

    return model.variants.find(variant => {
      if (!variant.options || variant.options.length < 2) return false;
      
      const variantColorId = variant.options[model.colorOptionIndex];
      const variantSizeId = variant.options[model.sizeOptionIndex];
      
      return variantColorId === colorId && variantSizeId === sizeId;
    });
  };

  // ============================================
  // 🖼️ FUNZIONI HELPER PER IMMAGINI MOCKUP - VERSIONE MIGLIORATA
  // ============================================

  /**
   * 🎯 FILTRO MOCKUP COMPLETO: Mostra TUTTI i mockup Printful
   * ESCLUDE SOLO: placement embroidery (embroidery_*)
   * INCLUDE: preview, back, front, left, right, ecc.
   */
  const filterMockupImages = (images) => {
    if (!Array.isArray(images)) return [];
    
    console.log('🖼️ ========================================');
    console.log('🖼️ Filtering for ALL MOCKUP images (excluding embroidery)');
    console.log('🖼️ Total images:', images.length);
    console.log('🖼️ ========================================');
    
    const mockups = images.filter((img, index) => {
      const type = String(img.type || '').toLowerCase();
      const position = String(img.position || '').toLowerCase();
      
      console.log(`📸 Image ${index + 1}: type="${type}" position="${position}"`);
      
      // ❌ ESCLUDI SOLO: Placement embroidery (non sono mockup visibili)
      if (type.includes('embroidery') || position.includes('embroidery')) {
        console.log(`  ❌ EMBROIDERY PLACEMENT - EXCLUDED`);
        return false;
      }
      
      // ❌ ESCLUDI: label (etichette, non mockup)
      if (type.includes('label') || position.includes('label')) {
        console.log(`  ❌ LABEL - EXCLUDED`);
        return false;
      }
      
      // ✅ INCLUDI: Tutto il resto (preview, back, front, left, right, ecc.)
      console.log(`  ✅ MOCKUP - INCLUDED`);
      return true;
    });
    
    console.log('🖼️ ========================================');
    console.log(`🖼️ Result: ${images.length} images → ${mockups.length} mockups`);
    console.log('🖼️ ========================================');
    
    return mockups;
  };

  /**
   * Ordina immagini per priorità (preview first)
   */
  const prioritizeImages = (images) => {
    if (!Array.isArray(images) || images.length === 0) return [];
    
    const getPriority = (img) => {
      const type = String(img.type || '').toLowerCase();
      const position = String(img.position || '').toLowerCase();
      
      // Priorità 1: Preview front = mockup perfetto
      if (type === 'preview' && position === 'preview') return 1;
      
      // Priorità 2: Preview altre viste
      if (type === 'preview') return 2;
      
      // Priorità 3: Front position
      if (position === 'front') return 3;
      
      // Priorità 4: Back position
      if (position === 'back') return 4;
      
      // Priorità 5: Altri dettagli (left, right, ecc.)
      return 5;
    };
    
    // Ordina per priorità crescente (1 = più importante)
    const sorted = [...images].sort((a, b) => {
      const priorityA = getPriority(a);
      const priorityB = getPriority(b);
      return priorityA - priorityB;
    });
    
    console.log('🖼️ Images prioritized:', sorted.length);
    sorted.forEach((img, i) => {
      console.log(`  ${i + 1}. Priority ${getPriority(img)} - type:"${img.type}" position:"${img.position}"`);
    });
    
    return sorted;
  };

  /**
   * 🔥 FUNZIONE AGGIORNATA: Mostra tutte le viste del COLORE selezionato
   * Non più per variante singola, ma per TUTTE le taglie di quel colore
   */
  const getImagesForVariant = (model, variant) => {
    console.log('🖼️ ========================================');
    console.log('🖼️ Getting images for COLOR (all sizes)');
    console.log('🖼️ Model title:', model?.title);
    console.log('🖼️ Total images in model:', model?.images?.length || 0);
    
    if (!model) return [];
    
    // Se non c'è variante selezionata, usa tutte le immagini
    if (!variant) {
      console.log('🖼️ No variant selected, using all images');
      const allImages = model.images || [];
      const filtered = filterMockupImages(allImages);
      const prioritized = prioritizeImages(filtered);
      console.log(`🖼️ Result: ${allImages.length} → ${filtered.length} → ${prioritized.length} final`);
      console.log('🖼️ ========================================');
      return prioritized;
    }
    
    // 🔥 LOGICA NUOVA: Trova il colore della variante corrente
    const variantColorId = variant.options?.[model.colorOptionIndex];
    
    if (!variantColorId) {
      console.log('⚠️ Cannot determine color from variant');
      const allImages = model.images || [];
      const filtered = filterMockupImages(allImages);
      const prioritized = prioritizeImages(filtered);
      return prioritized;
    }
    
    console.log('🎨 Variant color ID:', variantColorId);
    
    // 🔥 STEP 1: Trova TUTTE le varianti di questo colore (tutte le taglie)
    const colorVariants = getVariantsByColor(model, variantColorId);
    console.log('🎨 Found', colorVariants.length, 'variants for this color');
    
    // 🔥 STEP 2: Raccogli tutti i variant_ids di questo colore
    const colorVariantIds = colorVariants.map(v => v.id);
    console.log('🎨 Color variant IDs:', colorVariantIds);
    
    // 🔥 STEP 3: Filtra immagini che hanno ALMENO UNO di questi variant_ids
    const colorImages = (model.images || []).filter(img => {
      // Se l'immagine ha variant_ids, controlla se almeno uno è del nostro colore
      if (Array.isArray(img.variant_ids) && img.variant_ids.length > 0) {
        const hasColorVariant = img.variant_ids.some(id => colorVariantIds.includes(id));
        return hasColorVariant;
      }
      // Se non ha variant_ids, potrebbe essere un'immagine generica - includiamola
      return true;
    });
    
    console.log('🎨 Images for this color:', colorImages.length);
    
    if (colorImages.length > 0) {
      // Filtra via design puri
      const mockupImages = filterMockupImages(colorImages);
      console.log(`🎨 After filter: ${colorImages.length} → ${mockupImages.length} mockups`);
      
      if (mockupImages.length > 0) {
        // Ordina per priorità
        const prioritized = prioritizeImages(mockupImages);
        console.log('✅ Using color-specific mockup images:', prioritized.length);
        console.log('🖼️ ========================================');
        return prioritized;
      }
    }
    
    // FALLBACK: Se non troviamo immagini per questo colore, usa tutte le immagini
    console.log('⚠️ No color-specific images found, using all images');
    const allImages = model.images || [];
    const mockupImages = filterMockupImages(allImages);
    const prioritized = prioritizeImages(mockupImages);
    console.log(`✅ Using all images: ${allImages.length} → ${mockupImages.length} → ${prioritized.length} final`);
    console.log('🖼️ ========================================');
    return prioritized;
  };

  // ============================================
  // 🎨 MOCKUP FUNCTIONS
  // ============================================

  /**
   * Carica mockup per un prodotto e colore
   */
  const loadMockups = async (productId, colorName) => {
    try {
      setMockupsLoading(true);
      setMockupsError(null);

      console.log(`📸 Loading mockups for product ${productId}, color: ${colorName}`);

      const response = await fetch(
        `${API_BASE_URL}/catalog/products/${productId}/mockups?color=${encodeURIComponent(colorName)}`
      );
      
      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to load mockups');
      }

      if (data.cached && data.mockups.length > 0) {
        console.log(`✅ Loaded ${data.mockups.length} mockups from cache`);
        setMockups(data.mockups);
        setHasMockups(true);
      } else {
        console.log('⚠️ No mockups in cache');
        setMockups([]);
        setHasMockups(false);
        
        // Opzionale: chiedi se generare
        // const shouldGenerate = window.confirm('Vuoi generare le anteprime per questo colore? (20-40 secondi)');
        // if (shouldGenerate) {
        //   await generateMockups(productId, colorName);
        // }
      }

    } catch (error) {
      console.error('❌ Error loading mockups:', error);
      setMockupsError(error.message);
      setMockups([]);
      setHasMockups(false);
    } finally {
      setMockupsLoading(false);
    }
  };

  /**
   * Genera mockups per un prodotto e colore
   */
  const generateMockups = async (productId, colorName) => {
    try {
      setMockupsLoading(true);
      setMockupsError(null);

      console.log(`🎨 Generating mockups for product ${productId}, color: ${colorName}`);

      const response = await fetch(
        `${API_BASE_URL}/catalog/products/${productId}/mockups/generate-sync`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({ color: colorName })
        }
      );

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.error || 'Failed to generate mockups');
      }

      console.log(`✅ Generated ${data.count} mockups`);
      
      // Filtra per il colore corrente
      const colorMockups = data.mockups.filter(m => 
        m.color.toLowerCase() === colorName.toLowerCase()
      );
      
      setMockups(colorMockups);
      setHasMockups(true);

    } catch (error) {
      console.error('❌ Error generating mockups:', error);
      setMockupsError(error.message);
      alert(`Errore generazione mockup: ${error.message}`);
    } finally {
      setMockupsLoading(false);
    }
  };


  // --- HANDLERS ---
  
  // 🔥 HANDLER: Cambio tipo prodotto
  const handleTypeChange = (newType) => {
    console.log('🔄 Changing type from', selectedType, 'to', newType);
    
    const newModel = productModels[newType];
    if (!newModel) return;

    setSelectedType(newType);

    // Mantieni colore se disponibile nel nuovo prodotto
    const colorStillAvailable = newModel.availableColors.some(c => c.id === selectedColorId);
    const newColorId = colorStillAvailable 
      ? selectedColorId 
      : newModel.availableColors[0]?.id || null;

    // Mantieni taglia se disponibile nel nuovo prodotto
    const sizeStillAvailable = newModel.availableSizes.some(s => s.id === selectedSizeId);
    const newSizeId = sizeStillAvailable 
      ? selectedSizeId 
      : newModel.availableSizes[0]?.id || null;

    setSelectedColorId(newColorId);
    setSelectedSizeId(newSizeId);

    // Trova nuova variante
    const newVariant = findVariantByColorSize(newModel, newColorId, newSizeId);
    setSelectedVariant(newVariant);

    // Aggiorna immagini
    const newImages = getImagesForVariant(newModel, newVariant);
    setCurrentImages(newImages);
    setCurrentImageIndex(0);

    console.log('✅ Type changed successfully');
  };

  // 🔥 HANDLER: Cambio colore - CON MOCKUPS
  const handleColorChange = async (newColorId) => {
    console.log('🎨 Changing color to:', newColorId);
    
    const currentModel = productModels[selectedType];
    if (!currentModel) return;

    setSelectedColorId(newColorId);
    setCurrentImageIndex(0);

    // Trova variante con nuovo colore e taglia corrente
    const newVariant = findVariantByColorSize(currentModel, newColorId, selectedSizeId);
    setSelectedVariant(newVariant);

    // Aggiorna immagini standard
    const newImages = getImagesForVariant(currentModel, newVariant);
    setCurrentImages(newImages);

    // 🎨 CARICA MOCKUPS PER IL NUOVO COLORE
    const colorInfo = currentModel.availableColors.find(c => c.id === newColorId);
    if (colorInfo && currentModel.id) {
      await loadMockups(currentModel.id, colorInfo.title);
    }

    console.log('✅ Color changed, images and mockups updated');
  };

  const handleSizeChange = (newSizeId) => {
    const currentModel = productModels[selectedType];
    if (!currentModel) return;

    setSelectedSizeId(newSizeId);

    const newVariant = findVariantByColorSize(currentModel, selectedColorId, newSizeId);
    setSelectedVariant(newVariant);
  };

  const handleImageChange = (index) => {
    setCurrentImageIndex(index);
  };

  const handleToggleFavorite = () => {
    const favoriteId = `${graphicName}_${selectedType}`;
    toggleFavorite(favoriteId);
  };

  const handleAddToCart = async () => {
    try {
      if (!selectedVariant || !selectedColorId || !selectedSizeId) {
        alert('Seleziona colore e taglia prima di aggiungere al carrello');
        return;
      }

      const currentModel = productModels[selectedType];
      const colorInfo = currentModel.availableColors.find(c => c.id === selectedColorId);
      const sizeInfo = currentModel.availableSizes.find(s => s.id === selectedSizeId);

      console.log('Adding to cart:', {
        type: selectedType,
        color: colorInfo?.title,
        size: sizeInfo?.title,
        variant: selectedVariant
      });

      // Usa il formato corretto per addFromProductDetail
      await addFromProductDetail({
        product: {
          id: `${graphicName}_${selectedType}`,
          title: `${getCleanTitle(graphicName)} - ${PRODUCT_TYPES[selectedType].label}`,
          image: currentImages[0]?.src || null,
          price: { min: selectedVariant.price }
        },
        selectedType,
        selectedColor: colorInfo?.title || 'N/A',
        selectedSize: sizeInfo?.title || 'N/A',
        selectedVariant: {
          id: selectedVariant.id,
          printifyVariantId: selectedVariant.id,
          price: selectedVariant.price,
          is_available: true
        },
        crossSell: false
      });

      // Mostra feedback positivo
      console.log('Item added to cart successfully');
      
    } catch (error) {
      console.error('Add to cart error:', error);
      
      let errorMessage = 'Errore durante l\'aggiunta al carrello';
      if (error.message.includes('already exists')) {
        errorMessage = 'Questo articolo è già nel tuo carrello';
      } else if (error.message.includes('network')) {
        errorMessage = 'Errore di connessione. Controlla la tua connessione internet.';
      }
      
      alert(`${errorMessage}\n\nDettagli: ${error.message}`);
    }
  };

  // AGGIUNGI QUESTA NUOVA FUNZIONE SUBITO DOPO handleAddToCart
  const handleBuyNow = async () => {
    try {
      // Prima aggiungi al carrello
      await handleAddToCart();
      
      // Se l'aggiunta ha successo, apri il checkout
      if (!cartError) {
        console.log('Opening checkout drawer for immediate purchase');
        setShowCheckoutDrawer(true);
      }
    } catch (error) {
      console.error('Buy now error:', error);
      // L'errore viene già gestito da handleAddToCart
    }
  };

  // --- EFFECTS ---
  useEffect(() => {
    const loadProductData = async () => {
      try {
        setLoading(true);
        setError(null);
        console.log('🚀 ========================================');
        console.log('🚀 Loading product data for:', graphicName);
        
        // 🔥 FIX: Converti slug URL in query di ricerca
        const searchQuery = slugToSearchQuery(graphicName);
        console.log('🔥 URL slug:', graphicName);
        console.log('🔥 Search query:', searchQuery);
        console.log('🚀 ========================================');

        const searchResults = await searchProducts(searchQuery);
        
        console.log('🔍 API returned', searchResults.length, 'products');
        console.log('🔍 API results:', searchResults);
        
        if (searchResults.length === 0) {
          console.error('❌ No products returned from API');
          setError(`Nessun prodotto trovato per "${graphicName}"`);
          return;
        }

        const { models, availableTypes } = await processSearchResults(searchResults);
        
        console.log('📊 Processing complete:');
        console.log('📊 - Models:', Object.keys(models));
        console.log('📊 - Available types:', availableTypes);
        
        if (availableTypes.length === 0) {
          console.error('❌ No compatible types found in', searchResults.length, 'products');
          console.error('❌ Product titles were:');
          searchResults.forEach((p, i) => {
            console.error(`   ${i + 1}. "${p.title}"`);
          });
          setError(`Prodotti trovati ma nessun tipo compatibile`);
          return;
        }

        setProductModels(models);
        setAvailableTypes(availableTypes);
        
        // Set initial type
        const initialType = availableTypes.includes('tshirt') ? 'tshirt' : availableTypes[0];
        console.log('✅ Initial type selected:', initialType);
        setSelectedType(initialType);

        // Set initial color & size
        const initialModel = models[initialType];
        console.log('✅ Initial model:', initialModel.title);
        console.log('✅ Available colors:', initialModel.availableColors.length);
        console.log('✅ Available sizes:', initialModel.availableSizes.length);
        
        const initialColorId = initialModel.availableColors[0]?.id || null;
        const initialSizeId = initialModel.availableSizes[0]?.id || null;

        console.log('✅ Initial color:', initialColorId);
        console.log('✅ Initial size:', initialSizeId);

        setSelectedColorId(initialColorId);
        setSelectedSizeId(initialSizeId);

        // Set initial variant
        const initialVariant = findVariantByColorSize(initialModel, initialColorId, initialSizeId);
        console.log('✅ Initial variant found:', initialVariant ? 'YES' : 'NO');
        if (initialVariant) {
          console.log('✅ Variant ID:', initialVariant.id);
          console.log('✅ Variant price:', initialVariant.price);
        }
        setSelectedVariant(initialVariant);

        // Set initial images
        const initialImages = getImagesForVariant(initialModel, initialVariant);
        console.log('✅ Initial images:', initialImages.length);
        setCurrentImages(initialImages);
        
        // 🎨 Carica mockups iniziali
        const initialColorInfo = initialModel.availableColors.find(c => c.id === initialColorId);
        if (initialColorInfo && initialModel.id) {
          console.log('🎨 Loading initial mockups...');
          await loadMockups(initialModel.id, initialColorInfo.title);
        }

        console.log('🎉 ========================================');
        console.log('🎉 Product data loaded successfully!');
        console.log('🎉 ========================================');
        
      } catch (error) {
        console.error('❌ ========================================');
        console.error('❌ Error loading product data:', error);
        console.error('❌ Error stack:', error.stack);
        console.error('❌ ========================================');
        setError('Errore durante il caricamento del prodotto');
      } finally {
        setLoading(false);
      }
    };

    loadProductData();
  }, [graphicName]);

  // --- COMPUTED VALUES ---
  const cleanTitle = getCleanTitle(graphicName);
  const currentModel = productModels[selectedType];
  const currentPrice = selectedVariant ? formatPrice(selectedVariant.price) : '25.00';
  const currentImage = currentImages[currentImageIndex];

  // --- LOADING/ERROR STATES ---
  if (loading) {
    return (
      <div className="product-detail-page">
        <div className="product-detail-loading">
          <div className="loading-spinner"></div>
          <p>Caricamento prodotto...</p>
        </div>
      </div>
    );
  }

  if (error || !currentModel) {
    return (
      <div className="product-detail-page">
        <div className="product-detail-error">
          <p>{error || 'Prodotto non trovato'}</p>
          <button onClick={() => navigate(-1)} className="back-to-products">
            ← Torna ai Prodotti
          </button>
        </div>
      </div>
    );
  }

  // --- MAIN RENDER ---
  return (
    <div className="product-detail-page">
      {/* Header */}
      <div className="product-detail-header">
        <button onClick={() => navigate(-1)} className="back-button">
          <ArrowLeft size={20} />
          Torna ai Prodotti
        </button>
      </div>

      {/* Main Container - 2 COLONNE */}
      <div className="product-detail-container">
        
        {/* ============ LEFT COLUMN - IMAGES ============ */}
        <div className="product-images">
          {/* Se ci sono mockups, mostra MockupGallery */}
          {hasMockups && mockups.length > 0 ? (
            <MockupGallery mockups={mockups} loading={mockupsLoading} />
          ) : (
            // Altrimenti usa la gallery standard
            <>
              <div className="main-image-container">
                {currentImage ? (
                  <img 
                    src={currentImage.src} 
                    alt={cleanTitle}
                    className="main-image"
                  />
                ) : (
                  <div className="image-placeholder">
                    <span>🖼️</span>
                    <p>Immagine non disponibile</p>
                  </div>
                )}

                {/* Favorite Heart */}
                <button
                  className={`favorite-heart ${isFavorite(`${graphicName}_${selectedType}`) ? 'active' : ''}`}
                  onClick={handleToggleFavorite}
                >
                  <Heart size={24} />
                </button>
              </div>

              {/* Image Gallery Thumbnails */}
              {currentImages.length > 1 && (
                <div className="image-gallery">
                  {currentImages.map((image, index) => (
                    <div
                      key={index}
                      className={`gallery-thumb ${index === currentImageIndex ? 'active' : ''}`}
                      onClick={() => handleImageChange(index)}
                    >
                      <img src={image.src} alt={`${cleanTitle} - ${index + 1}`} />
                    </div>
                  ))}
                </div>
              )}

              {/* Mockup loading indicator */}
              {mockupsLoading && (
                <div style={{ textAlign: 'center', padding: '20px', color: '#666' }}>
                  <div className="loading-spinner"></div>
                  <p>Caricamento mockup...</p>
                </div>
              )}
            </>
          )}
        </div>

        {/* ============ RIGHT COLUMN - CONTROLS ============ */}
        <div className="product-info">
          
          {/* Title & Price */}
          <h1 className="product-title">{cleanTitle}</h1>
          <div className="product-price">€{currentPrice}</div>

          {/* Product Description */}
          <div className="product-description">
            <strong>{cleanTitle}</strong> – <strong>The Only One</strong>
            <br /><br />
            Una maglia unica, creata una sola volta.
            <br />
            Non appena diventa tua, sparisce per sempre dallo store.
            <br />
            Un design pensato per chi vuole distinguersi e possedere qualcosa che racconta davvero chi sei.
          </div>

          {/* ===== PRODUCT TYPE SELECTOR (5 TYPES) ===== */}
          <div className="product-section">
            <h3>Tipo Prodotto</h3>
            <div className="type-buttons">
              {availableTypes.map(type => (
                <button
                  key={type}
                  className={`type-button ${selectedType === type ? 'active' : ''}`}
                  onClick={() => handleTypeChange(type)}
                >
                  {PRODUCT_TYPES[type].label}
                </button>
              ))}
            </div>
          </div>

          {/* ===== COLOR SELECTOR ===== */}
          <div className="product-section">
            <div className="color-section-header">
              <h3>Colore</h3>
              <span className="color-label">
                {currentModel.availableColors.find(c => c.id === selectedColorId)?.title || ''}
              </span>
            </div>
            <div className="color-options">
              {currentModel.availableColors.map(color => (
                <button
                  key={color.id}
                  className={`color-option ${selectedColorId === color.id ? 'active' : ''}`}
                  style={{ backgroundColor: getColorHex(color.title) }}
                  onClick={() => handleColorChange(color.id)}
                  title={color.title}
                />
              ))}
            </div>
          </div>

          {/* ===== SIZE SELECTOR ===== */}
          <div className="product-section">
            <h3>Taglia</h3>
            <div className="size-options">
              {currentModel.availableSizes.map(size => (
                <button
                  key={size.id}
                  className={`size-option ${selectedSizeId === size.id ? 'active' : ''}`}
                  onClick={() => handleSizeChange(size.id)}
                >
                  {size.title}
                </button>
              ))}
            </div>
          </div>

          {/* ===== ADD TO CART BUTTON ===== */}
         {/* ===== PURCHASE BUTTONS ===== */}
          <div className="purchase-buttons">
            <button
              className="add-to-cart-button"
              onClick={handleAddToCart}
              disabled={!selectedVariant || cartLoading}
            >
              <ShoppingCart size={20} />
              {hasItem(`${graphicName}_${selectedType}`, selectedVariant?.id) 
                ? 'Già nel Carrello' 
                : 'Aggiungi al Carrello'}
            </button>
            
            <button
              className="buy-now-button"
              onClick={handleBuyNow}
              disabled={!selectedVariant || cartLoading}
              style={{
                background: 'var(--detail-accent)',
                color: 'white',
                border: 'none'
              }}
            >
              Acquista Ora
            </button>
          </div>

          {/* Trust Badges */}
          <div className="trust-badges">
            <span>✓ Spedizione Gratuita</span>
            <span>✓ Reso Facile 30gg</span>
            <span>✓ Pagamento Sicuro</span>
          </div>
        </div>
      </div>

      {/* Checkout Drawer */}
      {showCheckoutDrawer && (
        <CheckoutDrawer onClose={() => setShowCheckoutDrawer(false)} />
      )}
    </div>
  );
};

export default ProductDetailPage;