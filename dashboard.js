/**
 * Football Triumphs Dashboard
 * An interactive visualization of football player data from 2015-2025
 * 
 * This dashboard provides multiple visualizations:
 * - Geographic distribution of players (World Map)
 * - Player customization with filters
 * - League/Position distribution (Sunburst chart)
 * - Top players leaderboard
 * - Player attributes comparison (Parallel coordinates)
 * - Player distribution by different dimensions (Stacked bar chart)
 * 
 * Last Updated: May 2025
 */

// ======================================================================
// GLOBAL STATE MANAGEMENT
// ======================================================================
const DashboardState = {
  rawData: [],               // Original unfiltered dataset
  filteredData: [],          // Current filtered dataset 
  worldMapData: null,        // Topojson data for the world map
  currentFilters: {          // Tracks active filters
    country: null,
    league: null,
    position: null,
    foot: 'both',
    height: { value: 180, tolerance: 5 },
    age: { value: 25, tolerance: 2 }
  },
  visualizations: {},        // References to chart objects

  pagination: {
    currentPage: 1,
    totalPages: 1,
    totalRecords: 0,
    isLoading: false,
    loadNextPage: function() {
      if (this.currentPage >= this.totalPages || this.isLoading) {
        return Promise.resolve(false);
      }
      
      this.isLoading = true;
      UI.showLoadingOverlay(`Loading page ${this.currentPage + 1}/${this.totalPages}...`);
      
      return fetch(`/api/football-data?page=${this.currentPage + 1}`)
        .then(response => {
          if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
          }
          return response.json();
        })
        .then(response => {
          const newData = enhanceData(response.data);
          DashboardState.rawData = [...DashboardState.rawData, ...newData];
          DashboardState.filteredData = applyCurrentFilters();
          
          this.currentPage = response.page;
          this.totalPages = response.total_pages;
          this.totalRecords = response.total;
          this.isLoading = false;
          
          updateVisualizations();
          UI.hideLoadingOverlay();
          return true;
        })
        .catch(error => {
          console.error('Error loading additional data:', error);
          this.isLoading = false;
          UI.hideLoadingOverlay();
          return false;
        });
    }
  },
  
  // Method to reset all filters
  resetFilters() {
    this.currentFilters = {
      country: null,
      league: null,
      position: null,
      foot: 'both',
      height: { value: 180, tolerance: 5 },
      age: { value: 25, tolerance: 2 }
    };
    this.filteredData = [...this.rawData];
  }
};

// ======================================================================
// INITIALIZATION AND CORE FUNCTIONALITY
// ======================================================================

/**
 * Initialize the dashboard when the DOM is fully loaded
 */
document.addEventListener('DOMContentLoaded', () => {
  // Show loading overlay
  UI.showLoadingOverlay('Loading football data...');
  
  // Initialize panel controls
  UI.initializePanelControls();
  
  // Handle window resize for responsive visualizations
  window.addEventListener('resize', debounce(redrawVisualizations, 250));
  
  // Setup event listeners for search functionality
  document.getElementById('player-search').addEventListener('input', event => {
    const searchTerm = event.target.value.toLowerCase();
    if (searchTerm.length < 2) {
      DashboardState.filteredData = applyCurrentFilters();
    } else {
      DashboardState.filteredData = DashboardState.rawData.filter(player => 
        player.short_name.toLowerCase().includes(searchTerm) || 
        player.long_name.toLowerCase().includes(searchTerm)
      );
    }
    updateVisualizations();
  });
  
  // Setup reset filters button
  document.getElementById('reset-filters').addEventListener('click', () => {
    DashboardState.resetFilters();
    UI.resetUIControls();
    updateVisualizations();
  });
  
  // Fetch football data from server
  fetchDataAndInitialize();
});

/**
 * Fetch data from the server and initialize the dashboard
 */

/**
 * Fetch data from the server and initialize the dashboard
 */
function fetchDataAndInitialize() {
  UI.showLoadingOverlay('Loading football player data...');

  fetch('/api/football-data')
    .then(response => {
      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
      // ensure JSON
      const ct = response.headers.get('Content-Type')||'';
      if (!ct.includes('application/json')) {
        throw new Error(`Expected JSON, got ${ct}`);
      }
      return response.json();
    })
    .then(json => {
      console.log('[api payload]', json);       // 👈 raw server response
      if (!json.data || !Array.isArray(json.data)) {
        console.error('Unexpected payload shape', json);
        // try a smaller subset
        return UI.retryWithSmallerDataset();
      }

      const { data, total, page, per_page, total_pages } = json;
      console.log(`Loaded ${data.length} / ${total} rows (page ${page}/${total_pages})`);

      DashboardState.pagination.currentPage = page;
      DashboardState.pagination.totalPages  = total_pages;
      DashboardState.pagination.totalRecords= total;

      DashboardState.rawData      = enhanceData(data);
      DashboardState.filteredData = [...DashboardState.rawData];
      // ← INSERT HERE ↓
      fillPlayerDatalist(DashboardState.rawData);
      fillFilterOptions(DashboardState.rawData);

            initializeDashboard();
      UI.hideLoadingOverlay();
      UI.addLoadMoreButton();                // 👈 hook up pagination "Load More"

      // ——————————————————————————————————————————
      // NOW WIRE UP YOUR HEADER COUNTERS & BUTTONS
      // ——————————————————————————————————————————
      document.getElementById('loaded-count').textContent  = DashboardState.pagination.currentPage;
      document.getElementById('total-batches').textContent = DashboardState.pagination.totalPages;
      document.getElementById('total-players').textContent = DashboardState.pagination.totalRecords.toLocaleString();

      // wire Load More
      document.getElementById('load-more').addEventListener('click', () => {
        DashboardState.pagination
          .loadNextPage()
          .then(ok => {
            if (ok) {
              document.getElementById('loaded-count').textContent = DashboardState.pagination.currentPage;
            }
          });
      });

      // wire Load All
      document.getElementById('load-all').addEventListener('click', () => {
        loadAllDataAtOnce();  // your existing function
      });

    })
    .catch(err => {
      console.error('Error loading data:', err);
    });
}



/**
 * Pre-process and enhance the raw data
 * @param {Array} data - Raw data from server
 * @returns {Array} - Enhanced data with derived properties
 */
function enhanceData(data) {
  return data.map(player => {
    // Parse and clean positions
    const positions = player.player_positions ? player.player_positions.split(',').map(p => p.trim()) : [];
    const mainPosition = positions.length > 0 ? positions[0] : 'Unknown';
    
    // Derive player position type
    let positionType = 'Unknown';
    if (/GK/.test(mainPosition)) positionType = 'Goalkeeper';
    else if (/CB|LB|RB|RWB|LWB|LCB|RCB/.test(mainPosition)) positionType = 'Defender';
    else if (/CM|CDM|CAM|RM|LM|LCM|RCM|LDM|RDM|LAM|RAM/.test(mainPosition)) positionType = 'Midfielder';
    else if (/ST|CF|RW|LW|RF|LF|RS|LS/.test(mainPosition)) positionType = 'Forward';
    
    // Use the year field directly from the API if available
    // The Python code now handles the fifa_version to year conversion
    const year = player.year || 2023;
    
    // Ensure all numerical values are properly converted
    const numericFields = [
      'overall', 'potential', 'value_eur', 'wage_eur', 'age', 'height_cm', 'weight_kg',
      'pace', 'shooting', 'passing', 'dribbling', 'defending', 'physic',
      'weak_foot', 'skill_moves', 'international_reputation',
      'attacking_crossing', 'attacking_finishing', 'attacking_heading_accuracy', 
      'attacking_short_passing', 'attacking_volleys', 'skill_dribbling', 
      'skill_curve', 'skill_fk_accuracy', 'skill_long_passing', 'skill_ball_control',
      'movement_acceleration', 'movement_sprint_speed', 'movement_agility', 
      'movement_reactions', 'movement_balance', 'power_shot_power',
      'power_jumping', 'power_stamina', 'power_strength', 'power_long_shots',
      'mentality_aggression', 'mentality_interceptions', 'mentality_positioning',
      'mentality_vision', 'mentality_penalties', 'mentality_composure',
      'defending_marking_awareness', 'defending_standing_tackle', 'defending_sliding_tackle',
      'goalkeeping_diving', 'goalkeeping_handling', 'goalkeeping_kicking',
      'goalkeeping_positioning', 'goalkeeping_reflexes', 'goalkeeping_speed',
      'release_clause_eur', 'club_team_id', 'league_id', 'nationality_id', 
      'nation_team_id', 'club_jersey_number', 'nation_jersey_number',
      'club_contract_valid_until_year', 'league_level'
    ];
    
    const enhancedPlayer = {
      ...player,
      positions,
      mainPosition,
      positionType,
      year: year
    };
    
    // Convert all numeric fields to numbers
    numericFields.forEach(field => {
      if (field in player) {
        enhancedPlayer[field] = isNaN(+player[field]) ? 0 : +player[field];
      } else {
        enhancedPlayer[field] = 0;
      }
    });
    
    return enhancedPlayer;
  });
}




/**
 * Initialize all dashboard components
 */
// Add to initialization
function initializeDashboard() {
  // Load available years for filtering
  fetch('/api/years')
    .then(response => response.json())
    .then(years => {
      console.log('Available years:', years);
      // You could use this to create a year filter UI component
    })
    .catch(error => console.error('Error loading years:', error));
  
  // Load statistics for dashboard overview
  fetch('/api/stats')
    .then(response => response.json())
    .then(stats => {
      console.log('Dataset statistics:', stats);
      // You could use this to show overall statistics
    })
    .catch(error => console.error('Error loading stats:', error));
  
  // Load filter options
  fetch('/api/filter-options')
    .then(response => response.json())
    .then(options => {
      console.log('Filter options:', options);
      // You could use this to populate filter dropdowns
    })
    .catch(error => console.error('Error loading filter options:', error));
  
  // Initialize all visualizations
  DashboardState.visualizations.geomap = GeoMap.initialize();
  DashboardState.visualizations.playerCustomization = PlayerCustomization.initialize();
  DashboardState.visualizations.sunburst = SunburstChart.initialize();
  DashboardState.visualizations.leaderboard = Leaderboard.initialize();
  DashboardState.visualizations.parallelCoordinates = ParallelCoordinates.initialize();
  DashboardState.visualizations.stackedBarChart = StackedBarChart.initialize();
  
  // Update the dashboard header count
  updateHeaderCount();
}


/**
 * Update header count with the number of filtered players
 */
function updateHeaderCount() {
  const headerTitle = document.querySelector('.logo-container h1');
  headerTitle.textContent = `Football Triumphs: Interactive Dashboard of Players (${DashboardState.filteredData.length.toLocaleString()} players)`;
}

/**
 * Apply all current filters to get filtered dataset
 * @returns {Array} - Filtered data based on current filters
 */
function applyCurrentFilters() {
  return DashboardState.rawData.filter(player => {
    // Apply country filter
    if (DashboardState.currentFilters.country && 
        player.nationality_name !== DashboardState.currentFilters.country) {
      return false;
    }
    
    // Apply league filter
    if (DashboardState.currentFilters.league && 
        player.league_name !== DashboardState.currentFilters.league) {
      return false;
    }
    
    // Apply position filter
    if (DashboardState.currentFilters.position && 
        !player.positions.includes(DashboardState.currentFilters.position)) {
      return false;
    }
    
    // Apply foot preference filter
    if (DashboardState.currentFilters.foot !== 'both' && 
        player.preferred_foot.toLowerCase() !== DashboardState.currentFilters.foot) {
      return false;
    }
    
    // Apply height filter
    const { value: targetHeight, tolerance: heightTolerance } = DashboardState.currentFilters.height;
    if (player.height_cm < targetHeight - heightTolerance || 
        player.height_cm > targetHeight + heightTolerance) {
      return false;
    }
    
    // Apply age filter
    const { value: targetAge, tolerance: ageTolerance } = DashboardState.currentFilters.age;
    if (player.age < targetAge - ageTolerance || 
        player.age > targetAge + ageTolerance) {
      return false;
    }

    // Apply year filter
    if (DashboardState.currentFilters.year && 
        player.year !== DashboardState.currentFilters.year) {
      return false;
    }
    
    // Player passed all filters
    return true;
  });
}

/**
 * Update all visualizations with current filtered data
 */
function updateVisualizations() {
  // Update each visualization with the filtered data
  GeoMap.update(DashboardState.filteredData);
  PlayerCustomization.update(DashboardState.filteredData);
  SunburstChart.update(DashboardState.filteredData);
  Leaderboard.update(DashboardState.filteredData);
  ParallelCoordinates.update(DashboardState.filteredData);
  StackedBarChart.update(DashboardState.filteredData);
  
  // Update the dashboard header count
  updateHeaderCount();
}

/**
 * Redraw all visualizations (e.g., when panel size changes)
 */
function redrawVisualizations() {
  // Check if each panel is visible and has a size before redrawing
  const visiblePanels = document.querySelectorAll('.dashboard-panel:not([style*="display: none"])');
  
  visiblePanels.forEach(panel => {
    const panelId = panel.id;
    const content = panel.querySelector('.panel-content');
    
    if (content.clientWidth > 0 && content.clientHeight > 0) {
      switch (panelId) {
        case 'geomap-panel':
          GeoMap.redraw();
          break;
        case 'player-panel':
          PlayerCustomization.redraw();
          break;
        case 'sunburst-panel':
          SunburstChart.redraw();
          break;
        case 'leaderboard-panel':
          Leaderboard.redraw();
          break;
        case 'parallel-panel':
          ParallelCoordinates.redraw();
          break;
        case 'barchart-panel':
          StackedBarChart.redraw();
          break;
      }
    }
  });
}

// ======================================================================
// UI UTILITIES
// ======================================================================

const UI = {
  /**
   * Show loading overlay with custom message
   * @param {string} message - Message to display in loading overlay
   */
  showLoadingOverlay(message = 'Loading...') {
    const overlay = document.getElementById('loading-overlay');
    const messageElement = overlay.querySelector('p');
    messageElement.textContent = message;
    overlay.style.display = 'flex';
  },
  
  /**
   * Hide loading overlay
   */
  hideLoadingOverlay() {
    document.getElementById('loading-overlay').style.display = 'none';
  },
  
  /**
   * Show error message
   * @param {string} message - Error message to display
   */
  showError(message) {
    this.hideLoadingOverlay();
    
    // Create error element if it doesn't exist
    let errorElement = document.querySelector('.error-message');
    if (!errorElement) {
      errorElement = document.createElement('div');
      errorElement.className = 'error-message';
      document.querySelector('.app-container').prepend(errorElement);
    }
    
    errorElement.textContent = message;
    errorElement.style.display = 'block';
  },
  
  /**
   * Reset UI controls to default values
   */
  resetUIControls() {
    // Reset height slider
    const heightSlider = document.getElementById('height-slider');
    const heightValue = document.getElementById('height-value');
    heightSlider.value = 180;
    heightValue.textContent = '180 cm';
    
    // Reset age slider
    const ageSlider = document.getElementById('age-slider');
    const ageValue = document.getElementById('age-value');
    ageSlider.value = 25;
    ageValue.textContent = '25 yrs';
    
    // Reset foot preference buttons
    const footButtons = document.querySelectorAll('.foot-btn');
    footButtons.forEach(btn => btn.classList.remove('active'));
    document.getElementById('foot-both').classList.add('active');
    
    // Reset search box
    document.getElementById('player-search').value = '';
  },
  
  /**
   * Initialize panel controls (expand/collapse, close)
   */
  initializePanelControls() {
    // Setup expand buttons
    const expandButtons = document.querySelectorAll('.expand-btn');
    expandButtons.forEach(button => {
      button.addEventListener('click', event => {
        const panel = event.target.closest('.dashboard-panel');
        panel.classList.toggle('expanded');
        
        if (panel.classList.contains('expanded')) {
          // Save original position
          panel.dataset.originalGridColumn = panel.style.gridColumn;
          panel.dataset.originalGridRow = panel.style.gridRow;
          
          // Expand to full size
          panel.style.gridColumn = '1 / -1';
          panel.style.gridRow = '1 / -1';
          panel.style.zIndex = '10';
        } else {
          // Restore original position
          panel.style.gridColumn = panel.dataset.originalGridColumn || '';
          panel.style.gridRow = panel.dataset.originalGridRow || '';
          panel.style.zIndex = '';
        }
        
        // Redraw visualizations to fit new size
        setTimeout(redrawVisualizations, 300); // Allow CSS transitions to complete
      });
    });
    
    // Setup close buttons
    const closeButtons = document.querySelectorAll('.close-btn');
    closeButtons.forEach(button => {
      button.addEventListener('click', event => {
        const panel = event.target.closest('.dashboard-panel');
        panel.style.display = 'none';
      });
    });
  },
  
  /**
   * Create tooltip element for hover interactions
   * @param {Object} content - Tooltip content
   * @param {Event} event - Mouse event triggering the tooltip
   */
  createTooltip(content, event) {
    // Remove any existing tooltips
    this.removeTooltip();
    
    // Create tooltip element
    const tooltip = document.createElement('div');
    tooltip.className = 'tooltip';
    
    // Set tooltip content
    if (typeof content === 'string') {
      tooltip.innerHTML = content;
    } else if (content.title) {
      tooltip.innerHTML = `<strong>${content.title}</strong>${content.body ? '<br>' + content.body : ''}`;
    }
    
    // Add to document
    document.body.appendChild(tooltip);
    
    // Position tooltip near cursor
    tooltip.style.left = (event.pageX + 10) + 'px';
    tooltip.style.top = (event.pageY - 10) + 'px';
    
    // Adjust position if tooltip goes off screen
    const tooltipRect = tooltip.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    
    if (tooltipRect.right > viewportWidth) {
      tooltip.style.left = (event.pageX - tooltipRect.width - 10) + 'px';
    }
    
    return tooltip;
  },
  
  /**
   * Remove tooltip from the DOM
   */
  removeTooltip() {
    const tooltip = document.querySelector('.tooltip');
    if (tooltip) {
      tooltip.remove();
    }
  },
  
  /**
   * Retry loading with a smaller dataset
   */
  retryWithSmallerDataset() {
    const limit = 5000; // Request a smaller subset
    
    this.showLoadingOverlay('Retrying with smaller dataset...');
    
    fetch(`/api/football-data?limit=${limit}`)
      .then(response => {
        if (!response.ok) {
          throw new Error(`HTTP error! Status: ${response.status}`);
        }
        return response.json();
      })
      .then(response => {
        const data = response.data;
        console.log(`Loaded ${data.length} player records (limited sample)`);
        
        // Update pagination state
        DashboardState.pagination.currentPage = response.page || 1;
        DashboardState.pagination.totalPages = response.total_pages || 1;
        DashboardState.pagination.totalRecords = response.total || data.length;
        DashboardState.pagination.isLoading = false;
        
        DashboardState.rawData = enhanceData(data);
        DashboardState.filteredData = [...DashboardState.rawData];
        initializeDashboard();
        
        // Show warning about limited data
        const warningBanner = document.createElement('div');
        warningBanner.className = 'warning-banner';
        warningBanner.textContent = `Showing limited dataset (${data.length} of ${response.total} players). Some visualizations may be incomplete.`;
        document.querySelector('.app-container').prepend(warningBanner);
        
        this.hideLoadingOverlay();
      })
      .catch(error => {
        console.error('Error loading data even with limit:', error);
        this.showError('Failed to load data even with reduced size. Please try again later or contact support.');
      });
  },
  
  /**
   * Add a "Load More" button to load additional pages of data
   */
  addLoadMoreButton() {
    // Remove existing button if present
    const existingButton = document.getElementById('load-more-button');
    if (existingButton) {
      existingButton.remove();
    }
    
    // Only add if there are more pages to load
    if (DashboardState.pagination.currentPage < DashboardState.pagination.totalPages) {
      const button = document.createElement('button');
      button.id = 'load-more-button';
      button.className = 'load-more-btn';
      button.textContent = `Load More (${DashboardState.pagination.currentPage}/${DashboardState.pagination.totalPages})`;
      
      button.addEventListener('click', () => {
        DashboardState.pagination.loadNextPage().then(success => {
          if (success) {
            this.addLoadMoreButton(); // Update button with new page info
          }
        });
      });
      
      // Add to the bottom of the app container
      document.querySelector('.app-container').appendChild(button);
    }
  }
};


// ======================================================================
// UTILITY FUNCTIONS
// ======================================================================

/**
 * Debounce function to limit how often a function can be called
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in milliseconds
 * @returns {Function} - Debounced function
 */
function debounce(func, wait) {
  let timeout;
  return function(...args) {
    const context = this;
    clearTimeout(timeout);
    timeout = setTimeout(() => func.apply(context, args), wait);
  };
}

/**
 * Format large numbers for display
 * @param {number} num - Number to format
 * @returns {string} - Formatted number
 */
function formatNumber(num) {
  if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

/**
 * Format currency values
 * @param {number} value - Currency value in euros
 * @returns {string} - Formatted currency string
 */
function formatCurrency(value) {
  if (value >= 1000000) {
    return '€' + (value / 1000000).toFixed(1) + 'M';
  } else if (value >= 1000) {
    return '€' + (value / 1000).toFixed(1) + 'K';
  }
  return '€' + value;
}

// ======================================================================
// GEOMAP VISUALIZATION MODULE
// ======================================================================

const GeoMap = {
  svg: null,
  projection: null,
  container: null,
  colorScale: null,
  
  /**
   * Initialize the world map visualization
   * @returns {Object} - Reference to the map object
   */
  initialize() {
    this.container = document.getElementById('geomap');
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    
    // Clear any existing content
    this.container.innerHTML = '';
    
    // Create SVG container
    this.svg = d3.select(this.container)
      .append('svg')
      .attr('width', width)
      .attr('height', height);
    
    // Set up map projection
    this.projection = d3.geoNaturalEarth1()
      .scale(width / 6)
      .translate([width / 2, height / 2]);
    
    // Add loading message
    this.svg.append('text')
      .attr('x', width / 2)
      .attr('y', height / 2)
      .attr('text-anchor', 'middle')
      .text('Loading world map...');
    
    // Load world map data
    d3.json('https://unpkg.com/world-atlas@2/countries-110m.json')
      .then(data => {
        DashboardState.worldMapData = data;
        this.render(DashboardState.filteredData);
      })
      .catch(error => {
        console.error('Error loading world map data:', error);
        this.svg.select('text')
          .text('Failed to load world map data');
      });
    
    return this;
  },
  
  /**
   * Render the map with country data
   * @param {Array} data - Player data to visualize
   */
  render(data) {
    if (!DashboardState.worldMapData) return;
    
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    
    // Clear previous content
    this.svg.selectAll('*').remove();
    
    // Create a path generator
    const path = d3.geoPath().projection(this.projection);
    
    // Count players by nationality
    const playersByCountry = d3.rollup(
      data,
      v => v.length,
      d => d.nationality_name
    );
    
    // Get maximum player count for color scale
    const maxPlayers = d3.max(Array.from(playersByCountry.values())) || 1;
    
    // Create color scale
    this.colorScale = d3.scaleSequential()
      .domain([0, maxPlayers])
      .interpolator(d3.interpolateBlues);
    
    // Extract countries from topojson
    const countries = topojson.feature(
      DashboardState.worldMapData, 
      DashboardState.worldMapData.objects.countries
    ).features;
    
    // Add a background rect for the sea
    this.svg.append('rect')
      .attr('width', width)
      .attr('height', height)
      .attr('fill', '#f1f5f9');
    
    // Draw the map
    const mapGroup = this.svg.append('g');
    
    mapGroup.selectAll('path')
      .data(countries)
      .enter()
      .append('path')
      .attr('class', 'country')
      .attr('d', path)
      .attr('fill', d => {
        const countryName = d.properties.name;
        const count = playersByCountry.get(countryName) || 0;
        return count > 0 ? this.colorScale(count) : '#e2e8f0';
      })
      .attr('stroke', '#fff')
      .attr('stroke-width', '0.5px')
      .on('mouseover', (event, d) => {
        const countryName = d.properties.name;
        const count = playersByCountry.get(countryName) || 0;
        
        // Highlight country
        d3.select(event.target)
          .attr('stroke', 'var(--primary-color)')
          .attr('stroke-width', '1.5px');
        
        // Show tooltip
        UI.createTooltip({
          title: countryName,
          body: `Players: ${count}`
        }, event);
      })
      .on('mouseout', (event) => {
        d3.select(event.target)
          .attr('stroke', '#fff')
          .attr('stroke-width', '0.5px');
        
        UI.removeTooltip();
      })
      .on('click', (event, d) => {
        const countryName = d.properties.name;
        
        // Toggle country filter
        if (DashboardState.currentFilters.country === countryName) {
          DashboardState.currentFilters.country = null;
        } else {
          DashboardState.currentFilters.country = countryName;
        }
        
        // Apply filters and update visualizations
        DashboardState.filteredData = applyCurrentFilters();
        updateVisualizations();
      });
    
    // Add color legend
    this.createLegend();
    
    // Add active filter indicator if needed
    if (DashboardState.currentFilters.country) {
      this.svg.append('text')
        .attr('x', 20)
        .attr('y', 30)
        .attr('fill', 'var(--primary-color)')
        .attr('font-weight', 'bold')
        .text(`Filtered by: ${DashboardState.currentFilters.country}`);
    }
  },
  
  /**
   * Create a color legend for the map
   */
  createLegend() {
    const legendContainer = document.getElementById('geomap-legend');
    legendContainer.innerHTML = '';
    
    const legendWidth = 200;
    const legendHeight = 40;
    
    const legendSvg = d3.select(legendContainer)
      .append('svg')
      .attr('width', legendWidth)
      .attr('height', legendHeight);
    
    // Create legend gradient
    const gradient = legendSvg.append('defs')
      .append('linearGradient')
      .attr('id', 'geomap-gradient')
      .attr('x1', '0%')
      .attr('x2', '100%')
      .attr('y1', '0%')
      .attr('y2', '0%');
    
    // Add gradient stops
    const steps = 10;
    for (let i = 0; i <= steps; i++) {
      const offset = (i / steps) * 100 + '%';
      const value = i / steps * (d3.max(Array.from(d3.rollup(
        DashboardState.filteredData,
        v => v.length,
        d => d.nationality_name
      ).values())) || 1);
      
      gradient.append('stop')
        .attr('offset', offset)
        .attr('stop-color', this.colorScale(value));
    }
    
    // Draw gradient rectangle
    legendSvg.append('rect')
      .attr('x', 0)
      .attr('y', 10)
      .attr('width', legendWidth)
      .attr('height', 20)
      .style('fill', 'url(#geomap-gradient)');
    
    // Add labels
    legendSvg.append('text')
      .attr('x', 0)
      .attr('y', 8)
      .attr('font-size', '10px')
      .attr('text-anchor', 'start')
      .text('0 players');
    
    legendSvg.append('text')
      .attr('x', legendWidth)
      .attr('y', 8)
      .attr('font-size', '10px')
      .attr('text-anchor', 'end')
      .text(`${d3.max(Array.from(d3.rollup(
        DashboardState.filteredData,
        v => v.length,
        d => d.nationality_name
      ).values())) || 0} players`);
  },
  
  /**
   * Update the map visualization with new data
   * @param {Array} data - Updated player data
   */
  update(data) {
    this.render(data);
  },
  
  /**
   * Redraw the map (e.g., when panel is resized)
   */
  redraw() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;
    
    // Update SVG dimensions
    this.svg.attr('width', width).attr('height', height);
    
    // Update projection
    this.projection.scale(width / 6).translate([width / 2, height / 2]);
    
    // Re-render with current data
    this.render(DashboardState.filteredData);
  }
};

// ======================================================================
// PLAYER CUSTOMIZATION MODULE
// ======================================================================

const PlayerCustomization = {
  svg: null,
  container: null,
  
  /**
   * Initialize player customization panel
   * @returns {Object} - Reference to the customization object
   */
  initialize() {
    // Set up sliders
    const heightSlider = document.getElementById('height-slider');
    const heightValue = document.getElementById('height-value');
    const ageSlider = document.getElementById('age-slider');
    const ageValue = document.getElementById('age-value');
    
    // Height slider event
    heightSlider.addEventListener('input', () => {
      heightValue.textContent = `${heightSlider.value} cm`;
      DashboardState.currentFilters.height.value = parseInt(heightSlider.value);
      DashboardState.filteredData = applyCurrentFilters();
      this.updatePlayerStats();
      updateVisualizations();
    });
    
    // Age slider event
    ageSlider.addEventListener('input', () => {
      ageValue.textContent = `${ageSlider.value} yrs`;
      DashboardState.currentFilters.age.value = parseInt(ageSlider.value);
      DashboardState.filteredData = applyCurrentFilters();
      this.updatePlayerStats();
      updateVisualizations();
    });
    
    // Setup foot preference buttons
    const footButtons = document.querySelectorAll('.foot-btn');
    footButtons.forEach(button => {
      button.addEventListener('click', () => {
        footButtons.forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');
        
        const footPreference = button.id.replace('foot-', '');
        DashboardState.currentFilters.foot = footPreference;
        DashboardState.filteredData = applyCurrentFilters();
        this.updatePlayerStats();
        updateVisualizations();
      });
    });
    
    // Create player figure container
    this.container = document.getElementById('player-figure');
    this.drawPlayerFigure();
    
    // Initial player stats
    this.updatePlayerStats();
    
    return this;
  },
  
  /**
   * Draw the player figure silhouette
   */
  drawPlayerFigure() {
    // Clear any existing content
    this.container.innerHTML = '';
    
    // Create SVG for player figure
    this.svg = d3.select(this.container)
      .append('svg')
      .attr('width', '100%')
      .attr('height', '100%')
      .attr('viewBox', '0 0 100 150');
    
    // Draw player silhouette
    // Head
    this.svg.append('circle')
      .attr('cx', 50)
      .attr('cy', 25)
      .attr('r', 15)
      .attr('fill', '#64748b');
    
    // Body
    this.svg.append('path')
      .attr('d', 'M40,40 L60,40 L65,100 L35,100 Z')
      .attr('fill', '#3b82f6');
    
    // Arms
    this.svg.append('rect')
      .attr('x', 25)
      .attr('y', 40)
      .attr('width', 15)
      .attr('height', 40)
      .attr('fill', '#3b82f6');
    
    this.svg.append('rect')
      .attr('x', 60)
      .attr('y', 40)
      .attr('width', 15)
      .attr('height', 40)
      .attr('fill', '#3b82f6');
    
    // Legs
    this.svg.append('rect')
      .attr('x', 40)
      .attr('y', 100)
      .attr('width', 8)
      .attr('height', 40)
      .attr('fill', '#1e40af');
    
    this.svg.append('rect')
      .attr('x', 52)
      .attr('y', 100)
      .attr('width', 8)
      .attr('height', 40)
      .attr('fill', '#1e40af');
    
    // Add indicator for preferred foot
    const foot = DashboardState.currentFilters.foot;
    if (foot === 'left') {
      this.svg.append('circle')
        .attr('cx', 44)
        .attr('cy', 145)
        .attr('r', 5)
        .attr('fill', '#f59e0b');
    } else if (foot === 'right') {
      this.svg.append('circle')
        .attr('cx', 56)
        .attr('cy', 145)
        .attr('r', 5)
        .attr('fill', '#f59e0b');
    } else {
      // Both feet
      this.svg.append('circle')
        .attr('cx', 44)
        .attr('cy', 145)
        .attr('r', 4)
        .attr('fill', '#f59e0b');
      
      this.svg.append('circle')
        .attr('cx', 56)
        .attr('cy', 145)
        .attr('r', 4)
        .attr('fill', '#f59e0b');
    }
  },
  
  /**
   * Update player stats display
   */
  updatePlayerStats() {
    // Update player counts and average ratings
    const playerCount = DashboardState.filteredData.length;
    const avgRating = playerCount > 0 
      ? Math.round(d3.mean(DashboardState.filteredData, d => d.overall))
      : 0;
    
    document.getElementById('player-count').textContent = playerCount.toLocaleString();
    document.getElementById('avg-rating').textContent = avgRating;
    
    // Update the player figure for current filters
    this.drawPlayerFigure();
  },
  
  /**
   * Update the player customization panel
   * @param {Array} data - Updated player data
   */
  update(data) {
    this.updatePlayerStats();
  },
  
  /**
   * Redraw the player figure (e.g., when panel is resized)
   */
  redraw() {
    this.drawPlayerFigure();
  }
};

// ======================================================================
// SUNBURST CHART VISUALIZATION MODULE
// ======================================================================

const SunburstChart = {
  svg: null,
  container: null,
  width: 0,
  height: 0,
  radius: 0,
  arc: null,
  
  /**
   * Initialize sunburst chart
   * @returns {Object} - Reference to the sunburst chart object
   */
  initialize() {
    this.container = document.getElementById('sunburst-chart');
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;
    this.radius = Math.min(this.width, this.height) / 2;
    
    // Clear any existing content
    this.container.innerHTML = '';
    
    // Create SVG container
    this.svg = d3.select(this.container)
      .append('svg')
      .attr('width', this.width)
      .attr('height', this.height)
      .append('g')
      .attr('transform', `translate(${this.width / 2},${this.height / 2})`);
    
    // Create arc generator
    this.arc = d3.arc()
      .startAngle(d => d.x0)
      .endAngle(d => d.x1)
      .innerRadius(d => d.y0)
      .outerRadius(d => d.y1)
      .padAngle(0.02)
      .padRadius(this.radius);
    
    // Render the chart
    this.render(DashboardState.filteredData);
    
    return this;
  },
  
  /**
   * Prepare hierarchical data for sunburst chart
   * @param {Array} data - Player data
   * @returns {Object} - Hierarchical data structure
   */
  prepareHierarchicalData(data) {
    const hierarchyData = {
      name: "Football Players",
      children: []
    };
    
    // Group by league
    const leagueGroups = d3.group(data, d => d.league_name);
    
    leagueGroups.forEach((players, league) => {
      const leagueNode = {
        name: league,
        children: []
      };
      
      // Group by position type (derived in enhanceData function)
      const positionGroups = d3.group(players, d => d.positionType);
      
      positionGroups.forEach((posPlayers, positionType) => {
        const positionNode = {
          name: positionType,
          children: []
        };
        
        // Group by specific position
        const specificPositionGroups = d3.group(posPlayers, d => d.mainPosition);
        
        specificPositionGroups.forEach((specificPlayers, position) => {
          positionNode.children.push({
            name: position,
            value: specificPlayers.length
          });
        });
        
        leagueNode.children.push(positionNode);
      });
      
      hierarchyData.children.push(leagueNode);
    });
    
    return hierarchyData;
  },
  
  /**
   * Render sunburst chart
   * @param {Array} data - Player data
   */
  render(data) {
    // Clear previous content
    this.svg.selectAll('*').remove();
    
    // Prepare hierarchical data
    const hierarchyData = this.prepareHierarchicalData(data);
    
    // Create hierarchy and compute values
    const root = d3.hierarchy(hierarchyData)
      .sum(d => d.value ? d.value : 0)
      .sort((a, b) => b.value - a.value);
    
    // Create partition layout
    const partition = d3.partition()
      .size([2 * Math.PI, this.radius]);
    
    partition(root);
    
    // Create color scales
    const leagueColorScale = d3.scaleOrdinal(d3.schemeCategory10);
    const positionTypeColorScale = d3.scaleOrdinal(d3.schemeSet3);
    const specificPositionColorScale = d3.scaleOrdinal(d3.schemeSet2);
    
    // Draw arcs
    const path = this.svg.selectAll('path')
      .data(root.descendants().slice(1)) // Skip root
      .enter()
      .append('path')
      .attr('d', this.arc)
      .style('fill', d => {
        // Color by hierarchy level
        if (d.depth === 1) {
          return leagueColorScale(d.data.name);
        } else if (d.depth === 2) {
          return positionTypeColorScale(d.data.name);
        } else {
          return specificPositionColorScale(d.data.name);
        }
      })
      .style('stroke', '#fff')
      .style('stroke-width', '1px')
      .style('opacity', d => {
        // Highlight active filters
        if ((d.depth === 1 && d.data.name === DashboardState.currentFilters.league) ||
            (d.depth === 3 && d.data.name === DashboardState.currentFilters.position)) {
          return 1;
        }
        return 0.8;
      })
      .on('mouseover', (event, d) => {
        // Highlight path on hover
        d3.select(event.target)
          .style('opacity', 1)
          .style('stroke', '#000');
        
        // Show tooltip
        UI.createTooltip({
          title: d.data.name,
          body: `Players: ${d.value} (${Math.round(d.value / data.length * 100)}%)`
        }, event);
      })
      .on('mouseout', (event) => {
        // Restore default style
        d3.select(event.target)
          .style('opacity', d => {
            if ((d.depth === 1 && d.data.name === DashboardState.currentFilters.league) ||
                (d.depth === 3 && d.data.name === DashboardState.currentFilters.position)) {
              return 1;
            }
            return 0.8;
          })
          .style('stroke', '#fff');
        
        UI.removeTooltip();
      })
      .on('click', (event, d) => {
        if (d.depth === 1) {
          // League filter
          if (DashboardState.currentFilters.league === d.data.name) {
            DashboardState.currentFilters.league = null;
          } else {
            DashboardState.currentFilters.league = d.data.name;
          }
        } else if (d.depth === 3) {
          // Position filter (only specific positions)
          if (DashboardState.currentFilters.position === d.data.name) {
            DashboardState.currentFilters.position = null;
          } else {
            DashboardState.currentFilters.position = d.data.name;
          }
        }
        
        // Apply filters and update
        DashboardState.filteredData = applyCurrentFilters();
        updateVisualizations();
      });
    
    // Add labels for larger segments
    this.svg.selectAll('text')
      .data(root.descendants().slice(1).filter(d => {
        // Only add labels to segments that are large enough
        return (d.x1 - d.x0) > 0.2 && d.depth <= 2;
      }))
      .enter()
      .append('text')
      .attr('transform', d => {
        const x = (d.x0 + d.x1) / 2 * 180 / Math.PI;
        const y = (d.y0 + d.y1) / 2;
        const rotation = x - 90;
        return `rotate(${rotation}) translate(${y},0) rotate(${x < 180 ? 0 : 180})`;
      })
      .attr('dy', '0.35em')
      .attr('text-anchor', 'middle')
      .attr('font-size', d => d.depth === 1 ? '12px' : '10px')
      .text(d => {
        // Truncate long names
        const name = d.data.name;
        return name.length > 10 ? name.slice(0, 8) + '...' : name;
      })
      .style('pointer-events', 'none')
      .style('fill', '#fff')
      .style('font-weight', d => d.depth === 1 ? 'bold' : 'normal');
    
    // Add center circle with text
    this.svg.append('circle')
      .attr('r', this.radius * 0.12)
      .attr('fill', '#fff')
      .attr('stroke', '#ddd');
    
    this.svg.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '0.35em')
      .attr('font-size', '12px')
      .attr('font-weight', 'bold')
      .text(`${data.length} Players`);
    
    // Add active filter indicators
    if (DashboardState.currentFilters.league || DashboardState.currentFilters.position) {
      let filterText = '';
      
      if (DashboardState.currentFilters.league) {
        filterText += `League: ${DashboardState.currentFilters.league}`;
      }
      
      if (DashboardState.currentFilters.position) {
        if (filterText) filterText += ', ';
        filterText += `Pos: ${DashboardState.currentFilters.position}`;
      }
      
      this.svg.append('text')
        .attr('y', this.radius + 15)
        .attr('text-anchor', 'middle')
        .attr('font-size', '10px')
        .attr('fill', 'var(--primary-color)')
        .text(filterText);
    }
  },
  
  /**
   * Update sunburst chart with new data
   * @param {Array} data - Updated player data
   */
  update(data) {
    this.render(data);
  },
  
  /**
   * Redraw sunburst chart (e.g., when panel is resized)
   */
  redraw() {
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;
    this.radius = Math.min(this.width, this.height) / 2;
    
    // Update SVG dimensions
    d3.select(this.container).select('svg')
      .attr('width', this.width)
      .attr('height', this.height);
    
    this.svg.attr('transform', `translate(${this.width / 2},${this.height / 2})`);
    
    // Update arc generator
    this.arc = d3.arc()
      .startAngle(d => d.x0)
      .endAngle(d => d.x1)
      .innerRadius(d => d.y0)
      .outerRadius(d => d.y1)
      .padAngle(0.02)
      .padRadius(this.radius);
    
    // Re-render with current data
    this.render(DashboardState.filteredData);
  }
};

// ======================================================================
// LEADERBOARD VISUALIZATION MODULE
// ======================================================================

const Leaderboard = {
  container: null,
  currentPage: 1,
  itemsPerPage: 7,
  totalPages: 1,
  
  /**
   * Initialize leaderboard
   * @returns {Object} - Reference to the leaderboard object
   */
  initialize() {
    this.container = document.getElementById('leaderboard');
    
    // Set up pagination controls
    const prevButton = document.getElementById('prev-page');
    const nextButton = document.getElementById('next-page');
    
    prevButton.addEventListener('click', () => {
      if (this.currentPage > 1) {
        this.currentPage--;
        this.render(DashboardState.filteredData);
      }
    });
    
    nextButton.addEventListener('click', () => {
      if (this.currentPage < this.totalPages) {
        this.currentPage++;
        this.render(DashboardState.filteredData);
      }
    });
    
    // Initial render
    this.render(DashboardState.filteredData);
    
    return this;
  },
  
  /**
   * Render leaderboard with player data
   * @param {Array} data - Player data
   */
  render(data) {
    // Clear previous content
    this.container.innerHTML = '';
    
    // Sort players by overall rating
    const sortedPlayers = [...data].sort((a, b) => b.overall - a.overall);
    
    // Calculate pagination
    this.totalPages = Math.max(1, Math.ceil(sortedPlayers.length / this.itemsPerPage));
    this.currentPage = Math.min(this.currentPage, this.totalPages);
    
    // Update page info
    document.getElementById('page-info').textContent = `${this.currentPage} / ${this.totalPages}`;
    
    // Enable/disable pagination buttons
    document.getElementById('prev-page').disabled = this.currentPage === 1;
    document.getElementById('next-page').disabled = this.currentPage === this.totalPages;
    
    // Get current page items
    const startIndex = (this.currentPage - 1) * this.itemsPerPage;
    const endIndex = Math.min(startIndex + this.itemsPerPage, sortedPlayers.length);
    const pageItems = sortedPlayers.slice(startIndex, endIndex);
    
    // No players found message
    if (pageItems.length === 0) {
      const noData = document.createElement('div');
      noData.className = 'no-data-message';
      noData.textContent = 'No players found with current filters';
      this.container.appendChild(noData);
      return;
    }
    
    // Create leaderboard items
    pageItems.forEach((player, index) => {
      const rank = startIndex + index + 1;
      const item = document.createElement('div');
      item.className = 'leaderboard-item';
      
      // Highlight the top player with special styling
      if (rank === 1) {
        item.classList.add('top-player');
      }
      
      // Build item content
      item.innerHTML = `
        <div class="player-rank">${rank}</div>
        <div class="player-info">
          <div class="player-name">${player.short_name}</div>
          <div class="player-details">
            ${player.age} yrs | ${player.nationality_name} | ${player.mainPosition}
          </div>
        </div>
        <div class="player-rating">${player.overall}</div>
      `;
      
      // Add click handler to highlight player
      item.addEventListener('click', () => {
        // Toggle selected class on all items
        document.querySelectorAll('.leaderboard-item').forEach(el => {
          el.classList.remove('selected');
        });
        
        item.classList.add('selected');
        
        // Show tooltip with more player details
        const rect = item.getBoundingClientRect();
        const tooltipContent = `
          <strong>${player.long_name}</strong><br>
          Club: ${player.club_name}<br>
          League: ${player.league_name}<br>
          Value: ${formatCurrency(player.value_eur)}<br>
          Potential: ${player.potential}<br>
          FIFA: ${player.fifa_version || 'Unknown'}
        `;
        
        const tooltip = UI.createTooltip(tooltipContent, {
          pageX: rect.right,
          pageY: rect.top
        });
        
        // Remove tooltip when clicking elsewhere
        const clickHandler = event => {
          if (!item.contains(event.target)) {
            UI.removeTooltip();
            item.classList.remove('selected');
            document.removeEventListener('click', clickHandler);
          }
        };
        
        document.addEventListener('click', clickHandler);
      });
      
      this.container.appendChild(item);
    });
  },
  
  /**
   * Update leaderboard with new data
   * @param {Array} data - Updated player data
   */
  update(data) {
    // Reset to first page when data changes significantly
    if (Math.abs(data.length - DashboardState.rawData.length) > 10) {
      this.currentPage = 1;
    }
    
    this.render(data);
  },
  
  /**
   * Redraw leaderboard (e.g., when panel is resized)
   */
  redraw() {
    // Adjust items per page based on container height
    const containerHeight = this.container.clientHeight;
    this.itemsPerPage = Math.max(1, Math.floor((containerHeight - 20) / 60));
    
    this.render(DashboardState.filteredData);
  }
};

// ======================================================================
// PARALLEL COORDINATES VISUALIZATION MODULE
// ======================================================================

const ParallelCoordinates = {
  svg: null,
  container: null,
  dimensions: [],
  y: {},
  x: null,
  width: 0,
  height: 0,
  margin: { top: 30, right: 50, bottom: 40, left: 50 },
  lineGenerator: null,
  activeBrushes: {},
  
  /**
   * Initialize parallel coordinates visualization
   * @returns {Object} - Reference to the parallel coordinates object
   */
  initialize() {
    this.container = document.getElementById('parallel-plot');
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;
    
    // Clear any existing content
    this.container.innerHTML = '';
    
    // Create SVG container
    this.svg = d3.select(this.container)
      .append('svg')
      .attr('width', this.width)
      .attr('height', this.height);
    
    // Define dimensions to show - now using expanded dataset attributes
    this.dimensions = [
      { key: 'overall', label: 'Overall Rating' },
      { key: 'potential', label: 'Potential' },
      { key: 'value_eur', label: 'Value (€)', format: formatCurrency },
      { key: 'age', label: 'Age' },
      { key: 'height_cm', label: 'Height (cm)' },
      { key: 'pace', label: 'Pace' },
      { key: 'shooting', label: 'Shooting' },
      { key: 'passing', label: 'Passing' },
      { key: 'dribbling', label: 'Dribbling' },
      { key: 'defending', label: 'Defending' },
      { key: 'physic', label: 'Physical' }
    ];
    
    // Create scales for each dimension
    this.createScales(DashboardState.filteredData);
    
    // Create axes
    this.createAxes();
    
    // Create the line generator
    this.lineGenerator = d3.line()
      .defined(d => !isNaN(d[1]))
      .x(d => d[0])
      .y(d => d[1]);
    
    // Render the data
    this.render(DashboardState.filteredData);
    
    return this;
  },
  
  /**
   * Create scales for each dimension
   * @param {Array} data - Player data
   */
  createScales(data) {
    // Position of each axis
    this.x = d3.scalePoint()
      .domain(this.dimensions.map(d => d.key))
      .range([this.margin.left, this.width - this.margin.right]);
    
    // Create a scale for each dimension
    this.y = {};
    this.dimensions.forEach(dimension => {
      // Get min and max values with a small padding
      const extent = d3.extent(data, d => +d[dimension.key]);
      const min = extent[0] - (extent[1] - extent[0]) * 0.05;
      const max = extent[1] + (extent[1] - extent[0]) * 0.05;
      
      this.y[dimension.key] = d3.scaleLinear()
        .domain([min, max])
        .range([this.height - this.margin.bottom, this.margin.top]);
    });
  },
  
  /**
   * Create axes for each dimension
   */
  createAxes() {
    // Add a group for each dimension
    const axes = this.svg.selectAll('.dimension')
      .data(this.dimensions)
      .enter()
      .append('g')
      .attr('class', 'dimension')
      .attr('transform', d => `translate(${this.x(d.key)},0)`);
    
    // Add axis lines
    axes.append('g')
      .attr('class', 'axis')
      .each((d, i, nodes) => {
        d3.select(nodes[i]).call(d3.axisLeft(this.y[d.key]));
      })
      .append('text')
      .attr('y', this.margin.top - 15)
      .attr('text-anchor', 'middle')
      .attr('fill', 'var(--text-primary)')
      .text(d => d.label)
      .style('font-size', '10px')
      .style('font-weight', '500');
    
    // Add brushes to enable filtering
    axes.append('g')
      .attr('class', 'brush')
      .each((d, i, nodes) => {
        d3.select(nodes[i]).call(
          d3.brushY()
            .extent([
              [-8, this.margin.top],
              [8, this.height - this.margin.bottom]
            ])
            .on('start brush end', event => {
              this.brushed(event, d.key);
            })
        );
      });
  },
  
  /**
   * Handle brush events for filtering
   * @param {Object} event - D3 brush event
   * @param {string} key - Dimension key being brushed
   */
  brushed(event, key) {
    // Get brush selection
    const selection = event.selection;
    
    if (selection) {
      // Store the active brush
      this.activeBrushes[key] = selection.map(d => this.y[key].invert(d));
    } else {
      // Remove this brush from active brushes
      delete this.activeBrushes[key];
    }
    
    // Apply filters based on all active brushes
    this.applyBrushFilters();
  },
  
  /**
   * Apply filters based on active brushes
   */
  applyBrushFilters() {
    // If no active brushes, restore all data
    if (Object.keys(this.activeBrushes).length === 0) {
      DashboardState.filteredData = applyCurrentFilters();
      updateVisualizations();
      return;
    }
    
    // Filter data based on active brushes
    const brushFilteredData = DashboardState.rawData.filter(d => {
      // Check if the data point satisfies all active brushes
      return Object.entries(this.activeBrushes).every(([key, range]) => {
        const value = +d[key];
        return value >= range[1] && value <= range[0];
      });
    });
    
    // Apply other active filters
    DashboardState.filteredData = brushFilteredData.filter(d => {
      // Country filter
      if (DashboardState.currentFilters.country && 
          d.nationality_name !== DashboardState.currentFilters.country) {
        return false;
      }
      
      // League filter
      if (DashboardState.currentFilters.league && 
          d.league_name !== DashboardState.currentFilters.league) {
        return false;
      }
      
      // Position filter
      if (DashboardState.currentFilters.position && 
          !d.positions.includes(DashboardState.currentFilters.position)) {
        return false;
      }
      
      // Foot preference filter
      if (DashboardState.currentFilters.foot !== 'both' && 
          d.preferred_foot.toLowerCase() !== DashboardState.currentFilters.foot) {
        return false;
      }
      
      return true;
    });
    
    // Update visualizations
    updateVisualizations();
    
    // Highlight filtered paths
    this.highlightFilteredPaths();
  },
  
  /**
   * Highlight paths that pass the current filters
   */
  highlightFilteredPaths() {
    this.svg.selectAll('.player-line')
      .style('stroke-opacity', d => {
        const matchesFilter = DashboardState.filteredData.some(player => player.player_id === d.player_id);
        return matchesFilter ? 0.7 : 0.1;
      })
      .style('stroke-width', d => {
        const matchesFilter = DashboardState.filteredData.some(player => player.player_id === d.player_id);
        return matchesFilter ? 1.5 : 0.5;
      });
  },
  
  /**
   * Render the parallel coordinates chart
   * @param {Array} data - Player data
   */
  render(data) {
    // Clear existing lines
    this.svg.selectAll('.player-line').remove();
    
    // Draw background
    this.svg.selectAll('.background-line')
      .data(DashboardState.rawData.slice(0, 500)) // Use a subset for performance
      .enter()
      .append('path')
      .attr('class', 'player-line background-line')
      .attr('d', d => {
        return this.lineGenerator(this.dimensions.map(dimension => {
          return [this.x(dimension.key), this.y[dimension.key](+d[dimension.key])];
        }));
      })
      .style('fill', 'none')
      .style('stroke', '#e2e8f0')
      .style('stroke-width', 0.5)
      .style('stroke-opacity', 0.1);
    
    // Limit the number of lines to draw for performance
    const maxLines = 500;
    const sampleSize = Math.min(maxLines, data.length);
    const sampleStep = Math.max(1, Math.floor(data.length / sampleSize));
    const sampledData = data.filter((_, i) => i % sampleStep === 0);
    
    // Draw player lines
    this.svg.selectAll('.foreground-line')
      .data(sampledData)
      .enter()
      .append('path')
      .attr('class', 'player-line foreground-line')
      .attr('d', d => {
        return this.lineGenerator(this.dimensions.map(dimension => {
          return [this.x(dimension.key), this.y[dimension.key](+d[dimension.key])];
        }));
      })
      .style('fill', 'none')
      .style('stroke', d => {
        // Color by preferred foot
        return d.preferred_foot === 'Left' ? '#f59e0b' : '#3b82f6';
      })
      .style('stroke-width', 1.5)
      .style('stroke-opacity', 0.5)
      .on('mouseover', (event, d) => {
        // Highlight this line
        d3.select(event.target)
          .style('stroke-width', 3)
          .style('stroke-opacity', 1)
          .raise();
        
        // Show tooltip with expanded attributes
        const tooltipContent = `
          <strong>${d.short_name}</strong>

          ${d.age} yrs | ${d.height_cm} cm | ${d.nationality_name}

          ${d.club_name} | ${d.mainPosition}

          Overall: ${d.overall} | Potential: ${d.potential}

          Value: ${formatCurrency(d.value_eur)}
          `;

          UI.createTooltip(tooltipContent, event);
  })
  .on('mouseout', (event) => {
    // Restore default style
    d3.select(event.target)
      .style('stroke-width', 1.5)
      .style('stroke-opacity', 0.5);
    
    UI.removeTooltip();
  });

// Add a note about sampling if needed
if (data.length > maxLines) {
  this.svg.append('text')
    .attr('x', this.width - this.margin.right)
    .attr('y', this.height - 5)
    .attr('text-anchor', 'end')
    .attr('font-size', '10px')
    .attr('fill', '#64748b');
}
},

/**

Update parallel coordinates with new data

@param {Array} data - Updated player data
*/
update(data) {
// Update scales with new data
this.createScales(data);

// Update axes
this.svg.selectAll('.dimension .axis')
  .each((d, i, nodes) => {
    d3.select(nodes[i]).call(d3.axisLeft(this.y[d.key]));
  });

// Re-render with new data
this.render(data);
},

/**

Redraw parallel coordinates (e.g., when panel is resized)
*/
redraw() {
this.width = this.container.clientWidth;
this.height = this.container.clientHeight;

// Update SVG dimensions
this.svg.attr('width', this.width).attr('height', this.height);

// Update scales
this.x.range([this.margin.left, this.width - this.margin.right]);

this.dimensions.forEach(dimension => {
  this.y[dimension.key].range([this.height - this.margin.bottom, this.margin.top]);
});

// Update axes positions
this.svg.selectAll('.dimension')
  .attr('transform', d => `translate(${this.x(d.key)},0)`);

// Update axes
this.svg.selectAll('.dimension .axis')
  .each((d, i, nodes) => {
    d3.select(nodes[i]).call(d3.axisLeft(this.y[d.key]));
  });

// Update brush extents
this.svg.selectAll('.brush')
  .each((d, i, nodes) => {
    d3.select(nodes[i]).call(
      d3.brushY()
        .extent([
          [-8, this.margin.top],
          [8, this.height - this.margin.bottom]
        ])
    );
  });

// Re-render with current data
this.render(DashboardState.filteredData);
}
};

// ======================================================================
// STACKED BAR CHART VISUALIZATION MODULE
// ======================================================================

// Fixed StackedBarChart Module
const StackedBarChart = {
  svg: null,
  container: null,
  width: 0,
  height: 0,
  margin: { top: 40, right: 20, bottom: 60, left: 60 },
  currentDimension: 'league_name', // Changed default from 'age' to 'league_name'
  
  /**
   * Initialize stacked bar chart
   * @returns {Object} - Reference to the stacked bar chart object
   */
  initialize() {
    this.container = document.getElementById('stacked-barchart');
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;
    
    // Clear any existing content
    this.container.innerHTML = '';
    
    // Create SVG container
    this.svg = d3.select(this.container)
      .append('svg')
      .attr('width', this.width)
      .attr('height', this.height);
    
    // Set up dimension selector
    const axisSelect = document.getElementById('axis-select');
    if (axisSelect) {
      axisSelect.addEventListener('change', (event) => {
        this.currentDimension = event.target.value;
        this.render(DashboardState.filteredData);
      });
      
      // Set the initial value to match our default
      axisSelect.value = this.currentDimension;
    } else {
      console.error("Cannot find axis-select element");
    }
    
    // Render the chart
    this.render(DashboardState.filteredData);
    
    return this;
  },
  
  /**
   * Prepare data for the stacked bar chart based on selected dimension
   * @param {Array} data - Player data
   * @returns {Object} - Prepared data for visualization
   */
  prepareData(data) {
    if (!data || data.length === 0) {
      return { categories: [], series: [] };
    }
    
    // Define position types for stacking
    const positionTypes = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];
    
    // Group by the selected dimension
    let groupedData;
    
    switch (this.currentDimension) {
      case 'league_name':
        // Handle league grouping - limit to top leagues by player count
        const leagueCounts = d3.rollup(
          data,
          v => v.length,
          d => d.league_name || 'Unknown'
        );
        
        // Get top leagues by player count
        const topLeagues = Array.from(leagueCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(d => d[0]);
        
        // Group by top leagues
        groupedData = Array.from(
          d3.group(
            data.filter(d => topLeagues.includes(d.league_name || 'Unknown')),
            d => d.league_name || 'Unknown'
          )
        );
        break;
        
      case 'nationality_name':
        // Handle nationality grouping - limit to top nationalities
        const nationalityCounts = d3.rollup(
          data,
          v => v.length,
          d => d.nationality_name || 'Unknown'
        );
        
        // Get top nationalities by player count
        const topNationalities = Array.from(nationalityCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 10)
          .map(d => d[0]);
        
        // Group by top nationalities
        groupedData = Array.from(
          d3.group(
            data.filter(d => topNationalities.includes(d.nationality_name || 'Unknown')),
            d => d.nationality_name || 'Unknown'
          )
        );
        break;
        
      case 'preferred_foot':
        // Group by foot preference
        groupedData = Array.from(
          d3.group(
            data,
            d => d.preferred_foot || 'Unknown'
          )
        );
        break;
        
      case 'player_positions':
        // Group by main position
        groupedData = Array.from(
          d3.group(
            data,
            d => d.mainPosition || 'Unknown'
          )
        );
        
        // Limit to top positions if too many
        if (groupedData.length > 10) {
          const positionCounts = groupedData.map(([key, players]) => [key, players.length]);
          const topPositions = positionCounts
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(d => d[0]);
            
          groupedData = groupedData.filter(([key]) => topPositions.includes(key));
        }
        break;
        
      default:
        // Default grouping
        groupedData = Array.from(
          d3.group(
            data,
            d => d.league_name || 'Unknown'
          )
        );
    }
    
    // Format data for stacked bar chart
    const categories = groupedData.map(([key]) => key);
    
    // Count players by position type in each category
    const seriesData = {};
    positionTypes.forEach(posType => {
      seriesData[posType] = [];
    });
    
    // Fill in the data for each position type
    groupedData.forEach(([key, players]) => {
      const positionCounts = {};
      let total = players.length;
      
      // Count by position type
      positionTypes.forEach(posType => {
        positionCounts[posType] = players.filter(p => p.positionType === posType).length;
      });
      
      // Add to series data
      positionTypes.forEach(posType => {
        seriesData[posType].push({
          category: key,
          value: positionCounts[posType],
          percentage: total > 0 ? (positionCounts[posType] / total) * 100 : 0
        });
      });
    });
    
    // Convert to series array format
    const series = positionTypes.map(posType => ({
      name: posType,
      data: seriesData[posType]
    }));
    
    return { categories, series };
  },
  
  /**
   * Render the stacked bar chart
   * @param {Array} data - Player data
   */
  render(data) {
    // Clear previous content
    this.svg.selectAll('*').remove();
    
    if (!data || data.length === 0) {
      // Display a message if no data
      this.svg.append('text')
        .attr('x', this.width / 2)
        .attr('y', this.height / 2)
        .attr('text-anchor', 'middle')
        .text('No data available');
      return;
    }
    
    // Prepare data
    const { categories, series } = this.prepareData(data);
    
    if (categories.length === 0) {
      // Display a message if no categories
      this.svg.append('text')
        .attr('x', this.width / 2)
        .attr('y', this.height / 2)
        .attr('text-anchor', 'middle')
        .text('No data available for the selected dimension');
      return;
    }
    
    // Set up chart dimensions
    const chartWidth = this.width - this.margin.left - this.margin.right;
    const chartHeight = this.height - this.margin.top - this.margin.bottom;
    
    // Create scales
    const x = d3.scaleBand()
      .domain(categories)
      .range([0, chartWidth])
      .padding(0.1);
    
    // Calculate the maximum stacked value
    const stackedData = d3.stack()
      .keys(series.map(s => s.name))
      .value((d, key) => {
        const seriesItem = series.find(s => s.name === key);
        const dataPoint = seriesItem.data.find(item => item.category === d);
        return dataPoint ? dataPoint.value : 0;
      })(categories.map(c => ({ category: c })));
    
    const y = d3.scaleLinear()
      .domain([0, d3.max(stackedData[stackedData.length - 1], d => d[1]) || 1])
      .range([chartHeight, 0]);
    
    // Create color scale
    const color = d3.scaleOrdinal()
      .domain(series.map(s => s.name))
      .range(['#10b981', '#3b82f6', '#f59e0b', '#ef4444']);
    
    // Create chart group
    const chart = this.svg.append('g')
      .attr('transform', `translate(${this.margin.left},${this.margin.top})`);
    
    // Draw bars
    series.forEach((s, i) => {
      chart.selectAll(`.bar-${s.name}`)
        .data(s.data)
        .enter()
        .append('rect')
        .attr('class', `bar-${s.name}`)
        .attr('x', d => x(d.category))
        .attr('width', x.bandwidth())
        .attr('y', d => {
          // Calculate the starting y position based on the sum of previous series values
          let yStart = chartHeight;
          for (let j = 0; j < i; j++) {
            const prevSeries = series[j];
            const prevData = prevSeries.data.find(item => item.category === d.category);
            if (prevData) {
              yStart -= (chartHeight - y(prevData.value));
            }
          }
          return yStart - (chartHeight - y(d.value));
        })
        .attr('height', d => chartHeight - y(d.value))
        .attr('fill', color(s.name))
        .attr('stroke', '#fff')
        .attr('stroke-width', 0.5)
        .on('mouseover', function(event, d) {
          // Highlight on hover
          d3.select(this)
            .attr('stroke', '#000')
            .attr('stroke-width', 1);
          
          // Show tooltip
          const tooltip = d3.select('body')
            .append('div')
            .attr('class', 'tooltip')
            .style('position', 'absolute')
            .style('background', '#fff')
            .style('padding', '8px')
            .style('border-radius', '4px')
            .style('box-shadow', '0 2px 5px rgba(0,0,0,0.1)')
            .style('pointer-events', 'none')
            .style('opacity', 0);
          
          tooltip.html(`
            <strong>${s.name} in ${d.category}</strong><br>
            Count: ${d.value} players<br>
            Percentage: ${d.percentage.toFixed(1)}%
          `)
            .style('left', (event.pageX + 10) + 'px')
            .style('top', (event.pageY - 10) + 'px')
            .transition()
            .duration(200)
            .style('opacity', 1);
        })
        .on('mouseout', function() {
          // Restore default style
          d3.select(this)
            .attr('stroke', '#fff')
            .attr('stroke-width', 0.5);
          
          // Remove tooltip
          d3.select('.tooltip').remove();
        });
    });
    
    // Add x-axis
    chart.append('g')
      .attr('class', 'x-axis')
      .attr('transform', `translate(0,${chartHeight})`)
      .call(d3.axisBottom(x))
      .selectAll('text')
      .style('text-anchor', 'end')
      .attr('dx', '-.8em')
      .attr('dy', '.15em')
      .attr('transform', 'rotate(-45)')
      .text(d => {
        // Truncate long labels
        return d.length > 12 ? d.substring(0, 10) + '...' : d;
      });
    
    // Add y-axis
    chart.append('g')
      .attr('class', 'y-axis')
      .call(d3.axisLeft(y).ticks(5));
    
    // Add axis labels
    chart.append('text')
      .attr('class', 'x-axis-label')
      .attr('x', chartWidth / 2)
      .attr('y', chartHeight + 50)
      .attr('text-anchor', 'middle')
      .text(this.getLabelForDimension(this.currentDimension));
    
    chart.append('text')
      .attr('class', 'y-axis-label')
      .attr('transform', 'rotate(-90)')
      .attr('x', -chartHeight / 2)
      .attr('y', -40)
      .attr('text-anchor', 'middle')
      .text('Number of Players');
    
    // Add legend
    const legend = chart.append('g')
      .attr('class', 'legend')
      .attr('transform', `translate(${chartWidth - 120}, 10)`);
    
    series.map(s => s.name).forEach((name, i) => {
      const legendItem = legend.append('g')
        .attr('transform', `translate(0, ${i * 20})`);
      
      legendItem.append('rect')
        .attr('width', 15)
        .attr('height', 15)
        .attr('fill', color(name));
      
      legendItem.append('text')
        .attr('x', 20)
        .attr('y', 12)
        .style('font-size', '10px')
        .text(name);
    });
    
    // Add title
    chart.append('text')
      .attr('class', 'chart-title')
      .attr('x', chartWidth / 2)
      .attr('y', -15)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 'bold')
      .text(`Player Distribution by ${this.getLabelForDimension(this.currentDimension)}`);
  },
  
  /**
   * Get human-readable label for dimension
   * @param {string} dimension - Dimension key
   * @returns {string} - Human-readable label
   */
  getLabelForDimension(dimension) {
    const labels = {
      'league_name': 'League',
      'nationality_name': 'Nationality',
      'preferred_foot': 'Preferred Foot',
      'player_positions': 'Position'
    };
    
    return labels[dimension] || dimension;
  },
  
  /**
   * Update the chart with new data
   * @param {Array} data - Updated player data
   */
  update(data) {
    this.render(data);
  },
  
  /**
   * Redraw the chart when container size changes
   */
  redraw() {
    this.width = this.container.clientWidth;
    this.height = this.container.clientHeight;
    
    this.svg.attr('width', this.width)
      .attr('height', this.height);
    
    this.render(DashboardState.filteredData);
  }
};
// ======================================================================
// MOCK DATA GENERATOR (for development/testing)
// ======================================================================

/**

Generate mock player data for development/testing

@param {number} count - Number of players to generate

@returns {Array} - Array of mock player objects
*/
function generateMockData(count) {
const leagues = ['Premier League', 'LaLiga', 'Bundesliga', 'Serie A', 'Ligue 1', 'Eredivisie'];
const countries = ['England', 'Spain', 'Germany', 'Italy', 'France', 'Netherlands', 'Brazil', 'Argentina', 'Portugal'];
const positions = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const clubs = ['Manchester United', 'Barcelona', 'Bayern Munich', 'Juventus', 'PSG', 'Ajax', 'Real Madrid', 'Liverpool'];
const feet = ['Left', 'Right'];

return Array.from({ length: count }, (_, i) => {
const age = Math.floor(Math.random() * 20) + 18;
const overall = Math.floor(Math.random() * 30) + 65;
const mainPosition = positions[Math.floor(Math.random() * positions.length)];

// Derive position type
let positionType = 'Unknown';
if (mainPosition === 'GK') positionType = 'Goalkeeper';
else if (['CB', 'LB', 'RB'].includes(mainPosition)) positionType = 'Defender';
else if (['CDM', 'CM', 'CAM'].includes(mainPosition)) positionType = 'Midfielder';
else if (['LW', 'RW', 'ST'].includes(mainPosition)) positionType = 'Forward';

return {
  player_id: i + 1,
  player_url: `https://example.com/player/${i + 1}`,
  fifa_version: `FIFA ${Math.floor(Math.random() * 5) + 21}`,
  fifa_update: `Update ${Math.floor(Math.random() * 10) + 1}`,
  update_as_of: `2024-0${Math.floor(Math.random() * 9) + 1}-01`,
  short_name: `Player ${i + 1}`,
  long_name: `Test Player ${i + 1}`,
  player_positions: mainPosition,
  positions: [mainPosition],
  mainPosition,
  positionType,
  overall,
  potential: overall + Math.floor(Math.random() * 10),
  value_eur: Math.floor(Math.random() * 100000000),
  wage_eur: Math.floor(Math.random() * 500000),
  age,
  dob: `${2025 - age}-01-01`,
  height_cm: Math.floor(Math.random() * 30) + 165,
  weight_kg: Math.floor(Math.random() * 30) + 65,
  club_team_id: Math.floor(Math.random() * 1000),
  club_name: clubs[Math.floor(Math.random() * clubs.length)],
  league_id: Math.floor(Math.random() * 100),
  league_name: leagues[Math.floor(Math.random() * leagues.length)],
  league_level: Math.floor(Math.random() * 3) + 1,
  club_position: mainPosition,
  club_jersey_number: Math.floor(Math.random() * 99) + 1,
  club_loaned_from: null,
  club_joined_date: `2022-07-${Math.floor(Math.random() * 30) + 1}`,
  club_contract_valid_until_year: 2025 + Math.floor(Math.random() * 5),
  nationality_id: Math.floor(Math.random() * 100),
  nationality_name: countries[Math.floor(Math.random() * countries.length)],
  nation_team_id: Math.floor(Math.random() * 100),
  nation_position: mainPosition,
  nation_jersey_number: Math.floor(Math.random() * 23) + 1,
  preferred_foot: feet[Math.floor(Math.random() * feet.length)],
  weak_foot: Math.floor(Math.random() * 5) + 1,
  skill_moves: Math.floor(Math.random() * 5) + 1,
  international_reputation: Math.floor(Math.random() * 5) + 1,
  work_rate: ['High/High', 'High/Medium', 'Medium/Medium'][Math.floor(Math.random() * 3)],
  body_type: ['Normal', 'Lean', 'Stocky'][Math.floor(Math.random() * 3)],
  real_face: Math.random() > 0.5 ? 'Yes' : 'No',
  release_clause_eur: Math.floor(Math.random() * 200000000),
  player_tags: null,
  player_traits: null,
  pace: Math.floor(Math.random() * 40) + 60,
  shooting: Math.floor(Math.random() * 40) + 60,
  passing: Math.floor(Math.random() * 40) + 60,
  dribbling: Math.floor(Math.random() * 40) + 60,
  defending: Math.floor(Math.random() * 40) + 60,
  physic: Math.floor(Math.random() * 40) + 60,
  attacking_crossing: Math.floor(Math.random() * 40) + 60,
  attacking_finishing: Math.floor(Math.random() * 40) + 60,
  attacking_heading_accuracy: Math.floor(Math.random() * 40) + 60,
  attacking_short_passing: Math.floor(Math.random() * 40) + 60,
  attacking_volleys: Math.floor(Math.random() * 40) + 60,
  skill_dribbling: Math.floor(Math.random() * 40) + 60,
  skill_curve: Math.floor(Math.random() * 40) + 60,
  skill_fk_accuracy: Math.floor(Math.random() * 40) + 60,
  skill_long_passing: Math.floor(Math.random() * 40) + 60,
  skill_ball_control: Math.floor(Math.random() * 40) + 60,
  movement_acceleration: Math.floor(Math.random() * 40) + 60,
  movement_sprint_speed: Math.floor(Math.random() * 40) + 60,
  movement_agility: Math.floor(Math.random() * 40) + 60,
  movement_reactions: Math.floor(Math.random() * 40) + 60,
  movement_balance: Math.floor(Math.random() * 40) + 60,
  power_shot_power: Math.floor(Math.random() * 40) + 60,
  power_jumping: Math.floor(Math.random() * 40) + 60,
  power_stamina: Math.floor(Math.random() * 40) + 60,
  power_strength: Math.floor(Math.random() * 40) + 60,
  power_long_shots: Math.floor(Math.random() * 40) + 60,
  mentality_aggression: Math.floor(Math.random() * 40) + 60,
  mentality_interceptions: Math.floor(Math.random() * 40) + 60,
  mentality_positioning: Math.floor(Math.random() * 40) + 60,
  mentality_vision: Math.floor(Math.random() * 40) + 60,
  mentality_penalties: Math.floor(Math.random() * 40) + 60,
  mentality_composure: Math.floor(Math.random() * 40) + 60,
  defending_marking_awareness: Math.floor(Math.random() * 40) + 60,
  defending_standing_tackle: Math.floor(Math.random() * 40) + 60,
  defending_sliding_tackle: Math.floor(Math.random() * 40) + 60,
  goalkeeping_diving: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  goalkeeping_handling: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  goalkeeping_kicking: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  goalkeeping_positioning: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  goalkeeping_reflexes: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  goalkeeping_speed: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  ls: Math.floor(Math.random() * 40) + 60,
  st: Math.floor(Math.random() * 40) + 60,
  rs: Math.floor(Math.random() * 40) + 60,
  lw: Math.floor(Math.random() * 40) + 60,
  lf: Math.floor(Math.random() * 40) + 60,
  cf: Math.floor(Math.random() * 40) + 60,
  rf: Math.floor(Math.random() * 40) + 60,
  rw: Math.floor(Math.random() * 40) + 60,
  lam: Math.floor(Math.random() * 40) + 60,
  cam: Math.floor(Math.random() * 40) + 60,
  ram: Math.floor(Math.random() * 40) + 60,
  lm: Math.floor(Math.random() * 40) + 60,
  lcm: Math.floor(Math.random() * 40) + 60,
  cm: Math.floor(Math.random() * 40) + 60,
  rcm: Math.floor(Math.random() * 40) + 60,
  rm: Math.floor(Math.random() * 40) + 60,
  lwb: Math.floor(Math.random() * 40) + 60,
  ldm: Math.floor(Math.random() * 40) + 60,
  cdm: Math.floor(Math.random() * 40) + 60,
  rdm: Math.floor(Math.random() * 40) + 60,
  rwb: Math.floor(Math.random() * 40) + 60,
  lb: Math.floor(Math.random() * 40) + 60,
  lcb: Math.floor(Math.random() * 40) + 60,
  cb: Math.floor(Math.random() * 40) + 60,
  rcb: Math.floor(Math.random() * 40) + 60,
  rb: Math.floor(Math.random() * 40) + 60,
  gk: positionType === 'Goalkeeper' ? Math.floor(Math.random() * 40) + 60 : 10,
  year: 2025
};
});
}

/**
 * Modified function to load all data at once
 */
function loadAllDataAtOnce() {
  // Show loading overlay
  UI.showLoadingOverlay('Loading all football player data (this may take a while)...');
  
  // Calculate the total number of records to fetch based on pagination info
  const totalPages = DashboardState.pagination.totalPages;
  const totalRecords = DashboardState.pagination.totalRecords;
  
  console.log(`Attempting to load all ${totalRecords} players across ${totalPages} pages...`);
  
  // Create a large limit parameter to get all data in a single request
  const limit = totalRecords;
  
  // Make a single request with a large limit parameter
  fetch(`/api/football-data?limit=${limit}`)
    .then(response => {
      if (!response.ok) {
        throw new Error(`HTTP error! Status: ${response.status}`);
      }
      return response.json();
    })
    .then(response => {
      if (!response.data || !Array.isArray(response.data)) {
        throw new Error('Invalid data format received from server');
      }
      
      console.log(`Successfully loaded ${response.data.length} players in a single request`);
      
      // Process the data
      const newData = enhanceData(response.data);
      
      // Replace existing data with the complete dataset
      DashboardState.rawData = newData;
      DashboardState.filteredData = applyCurrentFilters();
      
      // Update pagination information
      DashboardState.pagination.currentPage = 1;
      DashboardState.pagination.totalPages = 1;
      
      // Update all visualizations
      updateVisualizations();
      
      // Hide the loading overlay
      UI.hideLoadingOverlay();
      
      // Display a success message
      const successMessage = document.createElement('div');
      successMessage.className = 'success-message';
      successMessage.textContent = `Loaded all ${newData.length} players successfully!`;
      successMessage.style = `
        position: fixed;
        top: 20px;
        right: 20px;
        background-color: var(--success-color);
        color: white;
        padding: 12px 20px;
        border-radius: 8px;
        box-shadow: var(--shadow-md);
        z-index: 1000;
        animation: fadeOut 5s forwards;
      `;
      
      // Add animation style
      const style = document.createElement('style');
      style.textContent = `
        @keyframes fadeOut {
          0% { opacity: 1; }
          70% { opacity: 1; }
          100% { opacity: 0; visibility: hidden; }
        }
      `;
      document.head.appendChild(style);
      
      document.body.appendChild(successMessage);
      
      // Remove the message after animation completes
      setTimeout(() => {
        successMessage.remove();
      }, 5000);
      
      // Replace the Load More button with a message
      const loadMoreButton = document.getElementById('load-more-button');
      if (loadMoreButton) {
        loadMoreButton.textContent = 'All Data Loaded';
        loadMoreButton.disabled = true;
        loadMoreButton.style.backgroundColor = 'var(--success-color)';
      }
    })
    .catch(error => {
      console.error('Error loading all data:', error);
      UI.hideLoadingOverlay();
      UI.showError(`Failed to load all data: ${error.message}. Try loading in chunks instead.`);
    });
}

/**
 * Create a "Load All Data" button to replace the "Load More" button
 */
function addLoadAllDataButton() {
  // Remove existing button if present
  const existingButton = document.getElementById('load-more-button');
  if (existingButton) {
    existingButton.remove();
  }
  
  // Create a new button
  const button = document.createElement('button');
  button.id = 'load-all-data-button';
  button.className = 'load-more-btn';
  button.textContent = `Load All Data (${DashboardState.pagination.totalRecords.toLocaleString()} players)`;
  button.style = `
    display: block;
    margin: 20px auto;
    padding: 12px 24px;
    background-color: var(--primary-color);
    color: white;
    border: none;
    border-radius: 8px;
    font-weight: 600;
    cursor: pointer;
    transition: background-color 0.3s;
    box-shadow: var(--shadow-sm);
  `;
  
  // Add hover effect
  button.addEventListener('mouseenter', () => {
    button.style.backgroundColor = '#1d4ed8'; // Darker blue
  });
  
  button.addEventListener('mouseleave', () => {
    button.style.backgroundColor = 'var(--primary-color)';
  });
  
  // Add click handler
  button.addEventListener('click', () => {
    // Ask for confirmation before loading all data
    if (confirm(`Are you sure you want to load all ${DashboardState.pagination.totalRecords.toLocaleString()} players? This may take a while and could slow down your browser.`)) {
      loadAllDataAtOnce();
    }
  });
  
  // Add to the bottom of the app container
  document.querySelector('.app-container').appendChild(button);
}

// Modified initialization to add our "Load All Data" button
document.addEventListener('DOMContentLoaded', () => {
  initializePanelExpansion();
  // Original initialization code...
  UI.showLoadingOverlay('Loading football data...');
  UI.initializePanelControls();
  window.addEventListener('resize', debounce(redrawVisualizations, 250));
  
  document.getElementById('player-search').addEventListener('input', event => {
    const searchTerm = event.target.value.toLowerCase();
    if (searchTerm.length < 2) {
      DashboardState.filteredData = applyCurrentFilters();
    } else {
      DashboardState.filteredData = DashboardState.rawData.filter(player => 
        player.short_name.toLowerCase().includes(searchTerm) || 
        player.long_name.toLowerCase().includes(searchTerm)
      );
    }
    updateVisualizations();
  });
  
  document.getElementById('reset-filters').addEventListener('click', () => {
    DashboardState.resetFilters();
    UI.resetUIControls();
    updateVisualizations();
  });
  
  // Add a custom button to the header to load all data
  const headerControls = document.querySelector('.header-controls');
  if (headerControls) {
    const loadAllButton = document.createElement('button');
    loadAllButton.className = 'load-all-btn';
    loadAllButton.innerHTML = '<i class="fas fa-database"></i> Load All Data';
    loadAllButton.style = `
      margin-left: 10px;
      padding: 8px 16px;
      background-color: rgba(255, 255, 255, 0.15);
      color: white;
      border: 1px solid rgba(255, 255, 255, 0.3);
      border-radius: 6px;
      cursor: pointer;
      font-weight: 500;
      transition: var(--transition);
      display: flex;
      align-items: center;
    `;
    
    loadAllButton.addEventListener('click', () => {
      if (confirm(`Are you sure you want to load all ${DashboardState.pagination.totalRecords.toLocaleString()} players? This may take a while and could slow down your browser.`)) {
        loadAllDataAtOnce();
      }
    });
    
    headerControls.appendChild(loadAllButton);
  }
  
  // Fetch initial data from server
  fetchDataAndInitialize();
});

// Override the original UI.addLoadMoreButton function to show both options
UI.addLoadMoreButton = function() {
  // Remove existing buttons if present
  const existingLoadMoreButton = document.getElementById('load-more-button');
  if (existingLoadMoreButton) {
    existingLoadMoreButton.remove();
  }
  
  const existingLoadAllButton = document.getElementById('load-all-data-button');
  if (existingLoadAllButton) {
    existingLoadAllButton.remove();
  }
  
  // Container for buttons
  const buttonContainer = document.createElement('div');
  buttonContainer.className = 'button-container';
  buttonContainer.style = `
    display: flex;
    justify-content: center;
    gap: 20px;
    margin: 20px 0;
  `;
  
  // Only add if there are more pages to load
  if (DashboardState.pagination.currentPage < DashboardState.pagination.totalPages) {
    // Add "Load More" button
    const loadMoreButton = document.createElement('button');
    loadMoreButton.id = 'load-more-button';
    loadMoreButton.className = 'load-more-btn';
    loadMoreButton.textContent = `Load More (${DashboardState.pagination.currentPage}/${DashboardState.pagination.totalPages})`;
    loadMoreButton.style = `
      padding: 12px 24px;
      background-color: var(--primary-color);
      color: white;
      border: none;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.3s;
      box-shadow: var(--shadow-sm);
    `;
    
    loadMoreButton.addEventListener('click', () => {
      DashboardState.pagination.loadNextPage().then(success => {
        if (success) {
          this.addLoadMoreButton(); // Update buttons with new page info
        }
      });
    });
    
    buttonContainer.appendChild(loadMoreButton);
    
    // Add "Load All" button
    const loadAllButton = document.createElement('button');
    loadAllButton.id = 'load-all-data-button';
    loadAllButton.className = 'load-all-btn';
    loadAllButton.textContent = `Load All Data (${DashboardState.pagination.totalRecords.toLocaleString()} players)`;
    loadAllButton.style = `
      padding: 12px 24px;
      background-color: var(--secondary-color);
      color: white;
      border: none;
      border-radius: 8px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.3s;
      box-shadow: var(--shadow-sm);
    `;
    
    loadAllButton.addEventListener('click', () => {
      if (confirm(`Are you sure you want to load all ${DashboardState.pagination.totalRecords.toLocaleString()} players? This may take a while and could slow down your browser.`)) {
        loadAllDataAtOnce();
      }
    });
    
    buttonContainer.appendChild(loadAllButton);
    
    // Add to the bottom of the app container
    document.querySelector('.app-container').appendChild(buttonContainer);
  } else {
    // Show "All Data Loaded" message
    const message = document.createElement('div');
    message.className = 'all-data-loaded';
    message.textContent = 'All Data Loaded';
    message.style = `
      text-align: center;
      padding: 12px;
      color: var(--success-color);
      font-weight: 600;
      margin: 20px 0;
    `;
    
    document.querySelector('.app-container').appendChild(message);
  }
};

// 1) Slide-out filter panel toggle
document
  .getElementById('toggle-filters')
  .addEventListener('click', () => {
    document
      .getElementById('filter-panel')
      .classList.toggle('expanded');
  });

// 2) Populate the player autocomplete <datalist>
function fillPlayerDatalist(data) {
  const dl = document.getElementById('player-list');
  dl.innerHTML = data.map(p => `<option value="${p.short_name}">`).join('');
}

function fillFilterOptions(data) {
  const leagues   = Array.from(new Set(data.map(d => d.league_name))).sort();
  const positions = Array.from(new Set(data.flatMap(d => d.player_positions))).sort();
  const L = document.getElementById('league-filter');
  leagues.forEach(l => L.insertAdjacentHTML('beforeend', `<option>${l}</option>`));
  const P = document.getElementById('position-filter');
  positions.forEach(p => P.insertAdjacentHTML('beforeend', `<option>${p}</option>`));
}


['year','league','position'].forEach(key => {
  const el = document.getElementById(
    key === 'year' 
      ? 'year-slider' 
      : `${key}-filter`
  );
  el.addEventListener('input', () => {
    // sync state
    DashboardState.currentFilters.year     = +document.getElementById('year-slider').value;
    DashboardState.currentFilters.league   = document.getElementById('league-filter').value || null;
    DashboardState.currentFilters.position = document.getElementById('position-filter').value || null;
    // update slider label
    document.getElementById('year-value').textContent = DashboardState.currentFilters.year;
    // re-filter & redraw
    DashboardState.filteredData = applyCurrentFilters();
    updateVisualizations();
  });
});
// 5) Reset filters button
document.getElementById('reset-filters')
  .addEventListener('click', () => {
    // clear HTML controls
    document.getElementById('year-slider').value = 2025;
    document.getElementById('year-value').textContent = 2025;
    document.getElementById('league-filter').value = '';
    document.getElementById('position-filter').value = '';
    document.getElementById('player-search').value = '';
    // reset state & redraw
    DashboardState.currentFilters = { year:2025, league:null, position:null };
    DashboardState.filteredData = DashboardState.rawData;
    updateAllVisualizations();
  });

// 6) Once your data loads, call these:
loadData().then(data => {
  DashboardState.rawData = data;
  DashboardState.filteredData = data;
  fillPlayerDatalist(data);
  fillFilterOptions(data);
  initializeVisualizations(data);
});