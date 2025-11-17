/**
 * MockupGallery Component
 * Gallery interattiva per mostrare mockup dinamici
 */

import { useState } from 'react';
import './MockupGallery.css';

const MockupGallery = ({ mockups, loading }) => {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [selectedGroup, setSelectedGroup] = useState(null);

  // Raggruppa mockup per option_group
  const groupedMockups = mockups.reduce((acc, mockup) => {
    const group = mockup.option_group || 'Default';
    if (!acc[group]) {
      acc[group] = [];
    }
    acc[group].push(mockup);
    return acc;
  }, {});

  const groups = Object.keys(groupedMockups);
  const currentGroup = selectedGroup || groups[0];
  const currentMockups = groupedMockups[currentGroup] || [];
  const selectedMockup = currentMockups[selectedIndex] || mockups[0];

  if (loading) {
    return (
      <div className="mockup-gallery-loading">
        <div className="spinner"></div>
        <p>Caricamento mockup...</p>
      </div>
    );
  }

  if (!mockups || mockups.length === 0) {
    return null;
  }

  const handlePrevious = () => {
    setSelectedIndex(prev => 
      prev > 0 ? prev - 1 : currentMockups.length - 1
    );
  };

  const handleNext = () => {
    setSelectedIndex(prev => 
      prev < currentMockups.length - 1 ? prev + 1 : 0
    );
  };

  const formatGroupName = (name) => {
    const translations = {
      'Flat': 'Vista Piatta',
      "Men's": 'Modello Uomo',
      "Women's": 'Modello Donna',
      'Lifestyle 1': 'Lifestyle',
      'Default': 'Generale'
    };
    return translations[name] || name;
  };

  return (
    <div className="mockup-gallery">
      {/* Immagine principale */}
      <div className="mockup-main">
        <button 
          className="mockup-nav-btn prev" 
          onClick={handlePrevious}
          aria-label="Precedente"
        >
          ‹
        </button>

        <div className="mockup-main-container">
          <img
            src={selectedMockup.mockup_url}
            alt={`${selectedMockup.option_group} - ${selectedMockup.mockup_type}`}
            className="mockup-main-image"
          />
          
          <div className="mockup-badge">
            {formatGroupName(selectedMockup.option_group)}
          </div>
        </div>

        <button 
          className="mockup-nav-btn next" 
          onClick={handleNext}
          aria-label="Successivo"
        >
          ›
        </button>
      </div>

      {/* Gruppi di tab */}
      {groups.length > 1 && (
        <div className="mockup-groups">
          {groups.map(group => (
            <button
              key={group}
              className={`mockup-group-btn ${currentGroup === group ? 'active' : ''}`}
              onClick={() => {
                setSelectedGroup(group);
                setSelectedIndex(0);
              }}
            >
              {formatGroupName(group)}
            </button>
          ))}
        </div>
      )}

      {/* Thumbnails */}
      <div className="mockup-thumbnails">
        {currentMockups.map((mockup, index) => (
          <button
            key={mockup.id}
            className={`mockup-thumb ${selectedIndex === index ? 'active' : ''}`}
            onClick={() => setSelectedIndex(index)}
          >
            <img
              src={mockup.mockup_url}
              alt={`Thumbnail ${index + 1}`}
              loading="lazy"
            />
          </button>
        ))}
      </div>

      {/* Counter */}
      <div className="mockup-counter">
        {selectedIndex + 1} / {currentMockups.length}
      </div>
    </div>
  );
};

export default MockupGallery;