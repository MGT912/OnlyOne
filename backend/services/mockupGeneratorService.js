/**
 * Mockup Generator Service
 * Gestisce la generazione dinamica di mockup tramite Printful Mockup Generator API
 */

const axios = require('axios');
const MockupCache = require('../models/MockupCache');

class MockupGeneratorService {
  constructor() {
    this.apiUrl = 'https://api.printful.com';
    this.apiToken = process.env.PRINTFUL_API_TOKEN;
    this.pollingInterval = 5000; // 5 secondi
    this.maxPollingAttempts = 60; // Max 5 minuti di attesa
  }

  /**
   * Headers per autenticazione Printful
   */
  getHeaders() {
    return {
      'Authorization': `Bearer ${this.apiToken}`,
      'Content-Type': 'application/json'
    };
  }

  /**
   * Crea un task per generare mockup
   */
  async createMockupTask(productId, variantIds, files, optionGroups = null, options = null) {
    try {
      // Option groups di default se non specificati
      const defaultOptionGroups = ['Flat', "Men's", "Women's", 'Lifestyle 1'];
      const defaultOptions = ['Front', 'Back'];

      const payload = {
        variant_ids: variantIds,
        format: 'jpg',
        files: files
      };

      // Aggiungi option_groups se specificati
      if (optionGroups && optionGroups.length > 0) {
        payload.option_groups = optionGroups;
      } else {
        payload.option_groups = defaultOptionGroups;
      }

      // Aggiungi options se specificati
      if (options && options.length > 0) {
        payload.options = options;
      } else {
        payload.options = defaultOptions;
      }

      console.log(`📸 Creazione task mockup per prodotto ${productId}`, {
        variantIds,
        optionGroups: payload.option_groups,
        options: payload.options
      });

      const response = await axios.post(
        `${this.apiUrl}/mockup-generator/create-task/${productId}`,
        payload,
        { headers: this.getHeaders() }
      );

      const taskKey = response.data.result.task_key;
      console.log(`✅ Task creato: ${taskKey}`);
      
      return taskKey;
    } catch (error) {
      console.error('❌ Errore creazione task mockup:', error.response?.data || error.message);
      throw new Error(`Impossibile creare task mockup: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Controlla lo stato di un task
   */
  async checkTaskStatus(taskKey) {
    try {
      const response = await axios.get(
        `${this.apiUrl}/mockup-generator/task`,
        {
          params: { task_key: taskKey },
          headers: this.getHeaders()
        }
      );

      return response.data.result;
    } catch (error) {
      console.error('❌ Errore controllo task:', error.response?.data || error.message);
      throw new Error(`Impossibile controllare stato task: ${error.response?.data?.error?.message || error.message}`);
    }
  }

  /**
   * Polling asincrono fino al completamento del task
   */
  async pollTaskUntilComplete(taskKey, onProgress = null) {
    let attempts = 0;

    while (attempts < this.maxPollingAttempts) {
      await this.sleep(this.pollingInterval);
      attempts++;

      const taskStatus = await this.checkTaskStatus(taskKey);
      
      console.log(`🔄 Polling tentativo ${attempts}/${this.maxPollingAttempts} - Status: ${taskStatus.status}`);

      // Callback di progresso
      if (onProgress) {
        onProgress({
          status: taskStatus.status,
          attempt: attempts,
          maxAttempts: this.maxPollingAttempts
        });
      }

      if (taskStatus.status === 'completed') {
        console.log('✅ Task completato!');
        return taskStatus.mockups;
      }

      if (taskStatus.status === 'failed') {
        throw new Error('Task fallito durante la generazione');
      }
    }

    throw new Error('Timeout: task non completato entro il tempo massimo');
  }

  /**
   * Funzione helper per sleep
   */
  sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Genera e cacha tutti i mockup per un prodotto e le sue varianti
   */
  async generateAndCacheMockups(syncProductId, printfulProductId, variants, files) {
    try {
      // Raggruppa varianti per colore
      const variantsByColor = this.groupVariantsByColor(variants);
      
      const allMockups = [];

      // Per ogni colore, genera i mockup
      for (const [color, colorVariants] of Object.entries(variantsByColor)) {
        console.log(`\n🎨 Generazione mockup per colore: ${color}`);
        
        // Estrai gli ID delle varianti Printful
        const variantIds = colorVariants.map(v => v.id);
        
        // Crea task
        const taskKey = await this.createMockupTask(
          printfulProductId,
          variantIds,
          files
        );

        // Polling fino al completamento
        const mockups = await this.pollTaskUntilComplete(taskKey);

        // Salva in cache
        for (const mockup of mockups) {
          const cached = await MockupCache.create({
            product_id: syncProductId,
            variant_id: mockup.variant_ids[0], // Primo variant ID
            color: color,
            mockup_type: mockup.placement || 'default',
            option_group: mockup.option || 'default',
            mockup_url: mockup.mockup_url,
            extra_mockup_url: mockup.extra_mockup_url || null
          });

          allMockups.push(cached);
        }

        console.log(`✅ ${mockups.length} mockup cachati per colore ${color}`);
      }

      return allMockups;
    } catch (error) {
      console.error('❌ Errore generazione mockup completa:', error);
      throw error;
    }
  }

  /**
   * Raggruppa varianti per colore
   */
  groupVariantsByColor(variants) {
    const grouped = {};
    
    variants.forEach(variant => {
      const color = variant.color || variant.name || 'default';
      if (!grouped[color]) {
        grouped[color] = [];
      }
      grouped[color].push(variant);
    });

    return grouped;
  }

  /**
   * Recupera mockup dalla cache o genera se necessario
   */
  async getMockups(syncProductId, color = null) {
    try {
      // Cerca nella cache
      let cachedMockups;
      
      if (color) {
        cachedMockups = await MockupCache.findByProductAndColor(syncProductId, color);
      } else {
        cachedMockups = await MockupCache.findByProduct(syncProductId);
      }

      // Controlla se la cache è valida (non scaduta)
      const validMockups = cachedMockups.filter(m => !MockupCache.isExpired(m));

      if (validMockups.length > 0) {
        console.log(`✅ Trovati ${validMockups.length} mockup in cache valida`);
        return validMockups;
      }

      console.log('⚠️ Cache scaduta o vuota - sarà necessaria una rigenerazione');
      return [];
    } catch (error) {
      console.error('❌ Errore recupero mockup:', error);
      throw error;
    }
  }

  /**
   * Invalida la cache per un prodotto
   */
  async invalidateCache(syncProductId, color = null) {
    try {
      if (color) {
        await MockupCache.deleteByProductAndColor(syncProductId, color);
      } else {
        await MockupCache.deleteByProduct(syncProductId);
      }
      console.log(`🗑️ Cache invalidata per prodotto ${syncProductId}${color ? ` - colore ${color}` : ''}`);
    } catch (error) {
      console.error('❌ Errore invalidazione cache:', error);
      throw error;
    }
  }
}

module.exports = new MockupGeneratorService();