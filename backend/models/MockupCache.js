/**
 * MockupCache Model
 * Gestisce la cache dei mockup generati in SQLite
 */

const db = require('./database');

class MockupCache {
  /**
   * Inizializza la tabella mockup_cache
   */
  static async init() {
    const createTableQuery = `
      CREATE TABLE IF NOT EXISTS mockup_cache (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        product_id TEXT NOT NULL,
        variant_id INTEGER NOT NULL,
        color TEXT NOT NULL,
        mockup_type TEXT NOT NULL,
        option_group TEXT,
        mockup_url TEXT NOT NULL,
        extra_mockup_url TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        expires_at TIMESTAMP NOT NULL,
        UNIQUE(product_id, variant_id, mockup_type, option_group)
      )
    `;

    try {
      await db.run(createTableQuery);
      
      // Crea indici per query più veloci
      await db.run('CREATE INDEX IF NOT EXISTS idx_product_id ON mockup_cache(product_id)');
      await db.run('CREATE INDEX IF NOT EXISTS idx_product_color ON mockup_cache(product_id, color)');
      await db.run('CREATE INDEX IF NOT EXISTS idx_expires_at ON mockup_cache(expires_at)');
      
      console.log('✅ Tabella mockup_cache inizializzata');
    } catch (error) {
      console.error('❌ Errore inizializzazione mockup_cache:', error);
      throw error;
    }
  }

  /**
   * Crea un nuovo record di mockup
   */
  static async create(data) {
    const {
      product_id,
      variant_id,
      color,
      mockup_type,
      option_group = 'default',
      mockup_url,
      extra_mockup_url = null
    } = data;

    // Calcola data di scadenza (72 ore da ora)
    const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();

    const query = `
      INSERT OR REPLACE INTO mockup_cache 
      (product_id, variant_id, color, mockup_type, option_group, mockup_url, extra_mockup_url, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `;

    try {
      const result = await db.run(query, [
        product_id,
        variant_id,
        color,
        mockup_type,
        option_group,
        mockup_url,
        extra_mockup_url,
        expiresAt
      ]);

      return {
        id: result.lastID,
        product_id,
        variant_id,
        color,
        mockup_type,
        option_group,
        mockup_url,
        extra_mockup_url,
        expires_at: expiresAt
      };
    } catch (error) {
      console.error('❌ Errore creazione mockup cache:', error);
      throw error;
    }
  }

  /**
   * Trova tutti i mockup per un prodotto
   */
  static async findByProduct(productId) {
    const query = `
      SELECT * FROM mockup_cache 
      WHERE product_id = ?
      ORDER BY color, option_group, mockup_type
    `;

    try {
      const mockups = await db.all(query, [productId]);
      return mockups;
    } catch (error) {
      console.error('❌ Errore ricerca mockup per prodotto:', error);
      throw error;
    }
  }

  /**
   * Trova mockup per prodotto e colore specifico
   */
  static async findByProductAndColor(productId, color) {
    const query = `
      SELECT * FROM mockup_cache 
      WHERE product_id = ? AND color = ?
      ORDER BY option_group, mockup_type
    `;

    try {
      const mockups = await db.all(query, [productId, color]);
      return mockups;
    } catch (error) {
      console.error('❌ Errore ricerca mockup per colore:', error);
      throw error;
    }
  }

  /**
   * Controlla se un mockup è scaduto
   */
  static isExpired(mockup) {
    const now = new Date();
    const expiresAt = new Date(mockup.expires_at);
    return now > expiresAt;
  }

  /**
   * Elimina mockup scaduti
   */
  static async deleteExpired() {
    const query = `
      DELETE FROM mockup_cache 
      WHERE expires_at < datetime('now')
    `;

    try {
      const result = await db.run(query);
      console.log(`🗑️ Eliminati ${result.changes} mockup scaduti`);
      return result.changes;
    } catch (error) {
      console.error('❌ Errore eliminazione mockup scaduti:', error);
      throw error;
    }
  }

  /**
   * Elimina tutti i mockup per un prodotto
   */
  static async deleteByProduct(productId) {
    const query = `DELETE FROM mockup_cache WHERE product_id = ?`;

    try {
      const result = await db.run(query, [productId]);
      return result.changes;
    } catch (error) {
      console.error('❌ Errore eliminazione mockup per prodotto:', error);
      throw error;
    }
  }

  /**
   * Elimina mockup per prodotto e colore
   */
  static async deleteByProductAndColor(productId, color) {
    const query = `DELETE FROM mockup_cache WHERE product_id = ? AND color = ?`;

    try {
      const result = await db.run(query, [productId, color]);
      return result.changes;
    } catch (error) {
      console.error('❌ Errore eliminazione mockup per colore:', error);
      throw error;
    }
  }

  /**
   * Ottieni statistiche cache
   */
  static async getStats() {
    try {
      const totalQuery = `SELECT COUNT(*) as total FROM mockup_cache`;
      const totalResult = await db.get(totalQuery);
      
      const expiredQuery = `
        SELECT COUNT(*) as expired 
        FROM mockup_cache 
        WHERE expires_at < datetime('now')
      `;
      const expiredResult = await db.get(expiredQuery);
      
      const byProductQuery = `
        SELECT product_id, COUNT(*) as count 
        FROM mockup_cache 
        GROUP BY product_id
      `;
      const byProduct = await db.all(byProductQuery);

      return {
        total: totalResult.total,
        expired: expiredResult.expired,
        valid: totalResult.total - expiredResult.expired,
        byProduct
      };
    } catch (error) {
      console.error('❌ Errore recupero statistiche:', error);
      throw error;
    }
  }
}

module.exports = MockupCache;