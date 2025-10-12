// src/pages/ProductsPage/components/ProductDetailPage.jsx - REFACTORED VERSION
import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Heart, ShoppingCart, X, Info, Target } from 'lucide-react';
import { useFavoritesContext } from '../../../contexts/FavoritesContext';
import { useCart } from '../../../hooks/useCart';
import SizeFinderModal from './SizeFinderModal';
import { SIZE_CHART_TSHIRT, findSizeIdByLabel, findBestAvailableSizeId } from '../../../utils/sizing';
import './ProductDetailPage.css';
import CheckoutDrawer from '../../CartPage/components/CheckoutDrawer';

// 🔥 IMPORT NUOVO API LAYER
import { searchProducts, fetchProductDetail } from '../../../api/catalog';

const ProductDetailPage = () => {
  const { graphicName } = useParams();
  const navigate = useNavigate();
  const { toggleFavorite, isFavorite } = useFavoritesContext();
  
  // Hook carrello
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
  const [productModels, setProductModels] = useState({}); // {tshirt: {...}, sweatshirt: {...}}
  const [availableTypes, setAvailableTypes] = useState([]); // ['tshirt', 'sweatshirt']
  
  // Stati di selezione
  const [selectedType, setSelectedType] = useState('tshirt');
  const [selectedColorId, setSelectedColorId] = useState(null);
  const [selectedSizeId, setSelectedSizeId] = useState(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  
  // Stati UI
  const [showSizeGuide, setShowSizeGuide] = useState(false);
  const [showSizeFinder, setShowSizeFinder] = useState(false);
  const [crossSellChecked, setCrossSellChecked] = useState(false);
  const [paymentMethodIndex, setPaymentMethodIndex] = useState(0);

  // Configurazioni
  const paymentMethods = ['PayPal', 'Apple Pay', 'Google Pay'];
  
  // Color mapping per swatch (espanso con più colori)
  const colorHexMap = {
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

  // --- UTILITY FUNCTIONS ---------------------------------------------------
  
  /**
   * Normalizza testo per comparazioni
   */
  const normalize = (text) => {
    if (!text || typeof text !== 'string') return '';
    return text
      .toLowerCase()
      .replace(/[_\-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  };

  /**
   * Determina il tipo di prodotto dal titolo
   */
  const getProductType = (title) => {
    if (!title) return 'other';
    const normalized = normalize(title);
    
    if (normalized.includes('t-shirt') || normalized.includes('t shirt') || normalized.includes('tshirt')) {
      return 'tshirt';
    }
    if (normalized.includes('sweatshirt') || normalized.includes('felpa') || normalized.includes('hoodie')) {
      return 'sweatshirt';
    }
    return 'other';
  };

  /**
   * Ottiene hex color da nome colore
   */
  const getColorHex = (colorName) => {
    if (!colorName) return '#CCCCCC';
    const normalized = normalize(colorName);
    return colorHexMap[normalized] || '#CCCCCC';
  };

  /**
   * Estrae colori disponibili da varianti
   */
  const extractColors = (variants) => {
    if (!Array.isArray(variants)) return [];
    
    const colorMap = new Map();
    variants.forEach(v => {
      if (v.color) {
        const colorId = normalize(v.color);
        if (!colorMap.has(colorId)) {
          colorMap.set(colorId, {
            id: colorId,
            title: v.color,
            hex: v.colorHex || getColorHex(v.color)
          });
        }
      }
    });
    
    return Array.from(colorMap.values());
  };

  /**
   * Estrae taglie disponibili da varianti
   */
  const extractSizes = (variants) => {
    if (!Array.isArray(variants)) return [];
    
    const sizeMap = new Map();
    variants.forEach(v => {
      if (v.size) {
        const sizeId = normalize(v.size);
        if (!sizeMap.has(sizeId)) {
          sizeMap.set(sizeId, {
            id: sizeId,
            title: v.size
          });
        }
      }
    });
    
    // Ordine standard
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
   * Trova variante per colore e taglia
   */
  const findVariantByColorSize = (variants, colorId, sizeId) => {
    if (!Array.isArray(variants)) return null;
    
    const normalizedColorId = colorId ? normalize(colorId) : null;
    const normalizedSizeId = sizeId ? normalize(sizeId) : null;
    
    return variants.find(v => {
      // Match usando options array
      if (Array.isArray(v.options)) {
        const hasColor = !normalizedColorId || 
          v.options.some(opt => normalize(opt) === normalizedColorId);
        const hasSize = !normalizedSizeId || 
          v.options.some(opt => normalize(opt) === normalizedSizeId);
        return hasColor && hasSize;
      }
      
      // Fallback: match diretto
      const colorMatch = !normalizedColorId || normalize(v.color) === normalizedColorId;
      const sizeMatch = !normalizedSizeId || normalize(v.size) === normalizedSizeId;
      return colorMatch && sizeMatch;
    }) || null;
  };

  /**
   * Ottiene varianti per colore
   */
  const getVariantsByColor = (model, colorId) => {
    if (!model?.variants) return [];
    const normalized = normalize(colorId);
    
    return model.variants.filter(v => {
      if (Array.isArray(v.options)) {
        return v.options.some(opt => normalize(opt) === normalized);
      }
      return normalize(v.color) === normalized;
    });
  };

  /**
   * Ottiene taglie per colore
   */
  const getSizesByColor = (model, colorId) => {
    const variants = getVariantsByColor(model, colorId);
    return extractSizes(variants);
  };

  /**
   * Verifica se colore ha stock
   */
  const colorHasStock = (model, colorId) => {
    return getVariantsByColor(model, colorId).some(v => v.inStock !== false);
  };

  /**
   * Ottiene immagini per colore
   */
  const getImagesForColor = (model, colorId) => {
    if (!model) return [];
    const byColor = getVariantsByColor(model, colorId);
    const ids = new Set(byColor.map(v => v.id));

    const imgs = (model.images || []).filter(img =>
      Array.isArray(img.variant_ids) && img.variant_ids.some(id => ids.has(id))
    );

    if (imgs.length) return imgs;

    // Fallback: front/back
    const fb = (model.images || []).filter(img => 
      img.position === 'front' || img.position === 'back'
    );
    if (fb.length) return fb;

    // Fallback finale
    return model.images || [];
  };

  // --- DATA PROCESSING ---------------------------------------------------

  /**
   * 🔥 NUOVO: Processa risultati ricerca usando nuovo formato backend
   */
  const processSearchResults = async (searchResults, graphicName) => {
    console.log('🔍 Processing search results for:', graphicName);
    console.log('📦 Results count:', searchResults.length);

    const models = {};
    const availableTypes = [];

    // Processa ogni prodotto trovato
    for (const product of searchResults) {
      const type = getProductType(product.title);
      console.log(`  📦 Product: ${product.title} → type: ${type}`);
      
      if ((type === 'tshirt' || type === 'sweatshirt') && !models[type]) {
        // Se il prodotto ha needsDetails, fetch dettaglio completo
        let fullProduct = product;
        
        if (product.needsDetails) {
          console.log(`  🔄 Fetching full details for product ${product.id}...`);
          try {
            fullProduct = await fetchProductDetail(product.id);
            console.log(`  ✅ Full details loaded:`, {
              variants: fullProduct.variants?.length,
              colors: fullProduct.availableColors?.length,
              sizes: fullProduct.availableSizes?.length
            });
          } catch (err) {
            console.error(`  ❌ Error fetching details:`, err);
            continue; // Skip questo prodotto
          }
        }
        
        models[type] = processProductModel(fullProduct);
        availableTypes.push(type);
        console.log(`  ✅ Added ${type} model`);
      }
      
      if (availableTypes.length === 2) break; // T-shirt e felpa trovate
    }

    console.log('✅ Processing complete. Available types:', availableTypes);
    return { models, availableTypes };
  };

  /**
   * Processa singolo prodotto in model
   */
  const processProductModel = (product) => {
    console.log('📦 Processing product model:', product.title);

    // Varianti già processate dal backend
    const variants = Array.isArray(product.variants) ? product.variants : [];
    
    console.log(`  Variants count: ${variants.length}`);

    // Estrai colori e taglie
    const availableColors = product.availableColors || extractColors(variants);
    const availableSizes = product.availableSizes || extractSizes(variants);
    
    console.log(`  Colors: ${availableColors.length}, Sizes: ${availableSizes.length}`);

    return {
      id: product.id,
      title: product.title,
      description: product.description || '',
      brand: product.brand || '',
      type: product.type || '',
      price: product.price || 0,
      priceFormatted: product.priceFormatted || `€${(product.price / 100).toFixed(2)}`,
      variants: variants,
      availableColors: availableColors,
      availableSizes: availableSizes,
      images: product.images || [],
      thumbnail: product.thumbnail || ''
    };
  };

  // --- DATA LOADING --------------------------------------------------------

  useEffect(() => {
    const loadProductData = async () => {
      try {
        setLoading(true);
        setError(null);

        console.log('🔍 Loading product:', graphicName);

        // 🔥 USA IL NUOVO API LAYER per cercare prodotti
        const results = await searchProducts(graphicName, 15);
        
        console.log('📦 Search results:', results.length);

        if (!results || results.length === 0) {
          throw new Error('Nessun prodotto trovato per questa grafica');
        }

        // Processa i risultati
        const { models, availableTypes } = await processSearchResults(results, graphicName);

        if (availableTypes.length === 0) {
          throw new Error('Nessun prodotto compatibile trovato');
        }

        setProductModels(models);
        setAvailableTypes(availableTypes);

        // Imposta selezione iniziale
        const initialType = availableTypes[0];
        setSelectedType(initialType);

        const model = models[initialType];
        if (model?.availableColors?.length > 0) {
          const firstColor = model.availableColors[0];
          setSelectedColorId(firstColor.id);

          const sizesForColor = getSizesByColor(model, firstColor.id);
          if (sizesForColor.length > 0) {
            // Trova taglia M o prima disponibile
            const mSize = sizesForColor.find(s => s.id === 'm');
            const initialSize = mSize || sizesForColor[0];
            setSelectedSizeId(initialSize.id);

            // Trova variante iniziale
            const variant = findVariantByColorSize(
              model.variants,
              firstColor.id,
              initialSize.id
            );
            setSelectedVariant(variant);
          }
        }

        console.log('✅ Product loaded successfully');

      } catch (err) {
        console.error('❌ Error loading product:', err);
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (graphicName) {
      loadProductData();
    }
  }, [graphicName]);

  // --- EVENT HANDLERS ------------------------------------------------------

  const handleBack = () => {
    navigate('/products');
  };

  const handleTypeChange = (type) => {
    setSelectedType(type);
    const model = productModels[type];
    
    if (model?.availableColors?.length > 0) {
      const firstColor = model.availableColors[0];
      setSelectedColorId(firstColor.id);
      
      const sizes = getSizesByColor(model, firstColor.id);
      if (sizes.length > 0) {
        setSelectedSizeId(sizes[0].id);
        const variant = findVariantByColorSize(model.variants, firstColor.id, sizes[0].id);
        setSelectedVariant(variant);
      }
    }
    
    setCurrentImageIndex(0);
  };

  const handleColorChange = (colorId) => {
    setSelectedColorId(colorId);
    const model = productModels[selectedType];
    
    const sizes = getSizesByColor(model, colorId);
    if (sizes.length > 0) {
      setSelectedSizeId(sizes[0].id);
      const variant = findVariantByColorSize(model.variants, colorId, sizes[0].id);
      setSelectedVariant(variant);
    }
    
    setCurrentImageIndex(0);
  };

  const handleSizeChange = (sizeId) => {
    setSelectedSizeId(sizeId);
    const model = productModels[selectedType];
    const variant = findVariantByColorSize(model.variants, selectedColorId, sizeId);
    setSelectedVariant(variant);
  };

  const handleAddToCart = async () => {
    if (!selectedVariant) {
      alert('Seleziona colore e taglia');
      return;
    }

    const model = productModels[selectedType];
    const cartItem = {
      productId: `${graphicName}_${selectedType}`,
      variantId: selectedVariant.id,
      productTitle: model.title,
      variantTitle: `${selectedVariant.color} - ${selectedVariant.size}`,
      price: selectedVariant.price,
      quantity: 1,
      imageSrc: model.thumbnail,
      graphicName: graphicName,
      type: selectedType
    };

    try {
      await addFromProductDetail(cartItem);
      setShowCheckoutDrawer(true);
    } catch (err) {
      console.error('Add to cart error:', err);
    }
  };

  const handleToggleFavorite = (e) => {
    e.stopPropagation();
    toggleFavorite(`${graphicName}_${selectedType}`);
  };

  // --- RENDER CONDITIONS ---------------------------------------------------

  if (loading) {
    return (
      <div className="product-detail-page loading">
        <div className="loading-spinner">Caricamento...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="product-detail-page error">
        <div className="error-container">
          <h2>Prodotto non trovato</h2>
          <p>{error}</p>
          <button onClick={handleBack}>Torna ai prodotti</button>
        </div>
      </div>
    );
  }

  const currentModel = productModels[selectedType];
  if (!currentModel) {
    return (
      <div className="product-detail-page error">
        <div className="error-container">
          <h2>Errore caricamento prodotto</h2>
          <button onClick={handleBack}>Torna ai prodotti</button>
        </div>
      </div>
    );
  }

  const currentImages = getImagesForColor(currentModel, selectedColorId);
  const currentImage = currentImages[currentImageIndex] || currentModel.images[0];
  const availableSizes = getSizesByColor(currentModel, selectedColorId);
  const isInFavorites = isFavorite(`${graphicName}_${selectedType}`);
  const isInCart = hasItem(`${graphicName}_${selectedType}`);

  // --- MAIN RENDER ---------------------------------------------------------

  return (
    <div className="product-detail-page">
      {/* Header */}
      <header className="detail-header">
        <button className="back-button" onClick={handleBack}>
          <ArrowLeft size={20} />
          <span>Prodotti</span>
        </button>
      </header>

      {/* Content Grid */}
      <div className="detail-content">
        {/* Image Section */}
        <div className="detail-images">
          <div className="main-image">
            <img 
              src={currentImage?.src || currentModel.thumbnail} 
              alt={currentModel.title}
            />
          </div>
          
          {currentImages.length > 1 && (
            <div className="image-thumbnails">
              {currentImages.map((img, idx) => (
                <button
                  key={idx}
                  className={`thumbnail ${idx === currentImageIndex ? 'active' : ''}`}
                  onClick={() => setCurrentImageIndex(idx)}
                >
                  <img src={img.src} alt={`View ${idx + 1}`} />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Info Section */}
        <div className="detail-info">
          <h1 className="product-title">{currentModel.title}</h1>
          
          <div className="product-price">
            {currentModel.priceFormatted}
          </div>

          {currentModel.description && (
            <p className="product-description">{currentModel.description}</p>
          )}

          {/* Type Selector */}
          {availableTypes.length > 1 && (
            <div className="product-section">
              <h3>Tipo Prodotto</h3>
              <div className="type-buttons">
                {availableTypes.map(type => (
                  <button
                    key={type}
                    className={`type-button ${selectedType === type ? 'selected' : ''}`}
                    onClick={() => handleTypeChange(type)}
                  >
                    {type === 'tshirt' ? 'T-Shirt' : 'Felpa'}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Color Selector */}
          <div className="product-section">
            <div className="color-section-header">
              <h3 className="color-label">
                Colore: {currentModel.availableColors.find(c => c.id === selectedColorId)?.title}
              </h3>
            </div>
            <div className="color-swatches">
              {currentModel.availableColors.map(color => (
                <button
                  key={color.id}
                  className={`color-swatch ${selectedColorId === color.id ? 'selected' : ''} ${!colorHasStock(currentModel, color.id) ? 'unavailable' : ''}`}
                  onClick={() => handleColorChange(color.id)}
                  style={{ backgroundColor: color.hex }}
                  title={color.title}
                  disabled={!colorHasStock(currentModel, color.id)}
                />
              ))}
            </div>
          </div>

          {/* Size Selector */}
          <div className="product-section">
            <div className="size-header">
              <h3>Taglia</h3>
              <button 
                className="size-guide-link" 
                onClick={() => setShowSizeGuide(true)}
              >
                <Info size={16} />
                Guida taglie
              </button>
            </div>
            <div className="size-buttons">
              {availableSizes.map(size => (
                <button
                  key={size.id}
                  className={`size-button ${selectedSizeId === size.id ? 'selected' : ''}`}
                  onClick={() => handleSizeChange(size.id)}
                >
                  {size.title}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="detail-actions">
            <button 
              className="add-to-cart-button"
              onClick={handleAddToCart}
              disabled={!selectedVariant || cartLoading}
            >
              <ShoppingCart size={20} />
              {isInCart ? 'Aggiungi ancora' : 'Aggiungi al carrello'}
            </button>
            
            <button 
              className={`favorite-button ${isInFavorites ? 'active' : ''}`}
              onClick={handleToggleFavorite}
            >
              <Heart size={20} fill={isInFavorites ? 'currentColor' : 'none'} />
            </button>
          </div>
        </div>
      </div>

      {/* Modals */}
      {showSizeGuide && (
        <div className="modal-overlay" onClick={() => setShowSizeGuide(false)}>
          <div className="modal-content" onClick={e => e.stopPropagation()}>
            <button className="modal-close" onClick={() => setShowSizeGuide(false)}>
              <X size={24} />
            </button>
            <h2>Guida alle Taglie</h2>
            {/* Size guide content */}
          </div>
        </div>
      )}

      {/* Checkout Drawer */}
      <CheckoutDrawer 
        isOpen={showCheckoutDrawer}
        onClose={() => setShowCheckoutDrawer(false)}
      />
    </div>
  );
};

export default ProductDetailPage;