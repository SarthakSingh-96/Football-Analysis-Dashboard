# ⚽ Football Triumphs: Interactive Dashboard

An interactive web-based dashboard for analyzing and visualizing football player data from 2015-2025. This dashboard provides comprehensive insights into player statistics, geographical distribution, and performance metrics.

![Football Dashboard](https://img.shields.io/badge/Status-Active-success)
![Python](https://img.shields.io/badge/Python-3.8+-blue)
![Flask](https://img.shields.io/badge/Flask-2.0+-green)
![D3.js](https://img.shields.io/badge/D3.js-v7-orange)

## 🌟 Features

### Interactive Visualizations
- **World Map**: Geographic distribution of players across countries
- **Sunburst Chart**: Hierarchical view of leagues and player positions
- **Parallel Coordinates**: Multi-dimensional player attributes comparison
- **Stacked Bar Chart**: Player distribution analysis by various dimensions
- **Top Players Leaderboard**: Dynamic ranking of top-performing players

### Advanced Filtering
- Year range selection (2015-2024)
- League and position filters
- Custom player attributes (height, age, foot preference)
- Country-based filtering
- Real-time data updates

### Data Management
- Paginated data loading for optimal performance
- Export functionality to CSV
- Responsive design for all screen sizes
- Search functionality for quick player lookup

## 🚀 Getting Started

### Prerequisites
- Python 3.8 or higher
- Modern web browser (Chrome, Firefox, Safari, Edge)

### Installation

1. Clone the repository:
```bash
git clone https://github.com/yourusername/Football_Analysis_Dashboard.git
cd Football_Analysis_Dashboard
```

2. Install required Python packages:
```bash
pip install flask pandas numpy flask-cors
```

3. Ensure the data file `male_players.csv` is in the project root directory

### Running the Application

1. Start the Flask server:
```bash
python server.py
```

2. Open your web browser and navigate to:
```
http://localhost:5000
```

3. The dashboard will load automatically. Use the filter panel and interactive charts to explore the data!

## 📁 Project Structure

```
Football_Analysis_Dashboard/
│
├── index.html              # Main HTML structure
├── dashboard.js            # JavaScript logic and D3.js visualizations
├── styles.css              # Styling and responsive design
├── server.py               # Flask backend API server
├── male_players.csv        # Main dataset
│
└── old data/               # Archived datasets
    ├── female_coaches.csv
    ├── female_players.csv
    ├── female_teams.csv
    ├── fifa_player_data.csv
    ├── male_coaches.csv
    ├── male_players.csv
    └── male_teams.csv
```

## 🛠️ Technology Stack

### Backend
- **Flask**: Python web framework for API endpoints
- **Pandas**: Data manipulation and analysis
- **NumPy**: Numerical computing
- **Flask-CORS**: Cross-Origin Resource Sharing support

### Frontend
- **HTML5/CSS3**: Structure and styling
- **JavaScript (ES6+)**: Application logic
- **D3.js v7**: Data visualization library
- **TopoJSON**: Geographic data handling
- **Font Awesome**: Icons
- **Google Fonts**: Typography (Inter font family)

## 📊 API Endpoints

### GET `/api/football-data`
Returns paginated player data with filters

**Query Parameters:**
- `page` (optional): Page number for pagination
- `year` (optional): Filter by specific year
- `league` (optional): Filter by league
- `position` (optional): Filter by player position

**Response:**
```json
{
  "data": [...],
  "page": 1,
  "total_pages": 10,
  "total_records": 10000
}
```

### GET `/api/filters`
Returns available filter options

**Response:**
```json
{
  "years": [2015, 2016, ...],
  "leagues": ["Premier League", "La Liga", ...],
  "positions": ["ST", "CM", "CB", ...]
}
```

## 🎨 Features in Detail

### World Map Visualization
- Interactive choropleth map showing player distribution by country
- Color-coded intensity based on player count
- Hover tooltips with detailed country information
- Click to filter data by selected country

### Sunburst Chart
- Hierarchical representation of leagues and positions
- Interactive drill-down capability
- Dynamic color schemes
- Breadcrumb navigation

### Parallel Coordinates Plot
- Compare multiple player attributes simultaneously
- Brushing and linking interactions
- Customizable axes
- Highlight specific player profiles

### Player Leaderboard
- Sort by various metrics (overall rating, value, wage)
- Player card design with detailed statistics
- Real-time updates based on active filters

## 🔧 Configuration

You can modify the following settings in `server.py`:

- **Port**: Change the port number (default: 5000)
- **Data File**: Update `DATA_FILE` path if using different datasets
- **Page Size**: Modify pagination settings

## 📝 Data Format

The dashboard expects CSV data with the following key columns:
- `fifa_version`: FIFA game version
- `player_name`: Player name
- `nationality`: Player nationality
- `overall`: Overall rating
- `value_eur`: Market value in euros
- `age`, `height_cm`, `weight_kg`: Physical attributes
- `pace`, `shooting`, `passing`, `dribbling`, `defending`, `physic`: Skill ratings
- `club_name`: Current club
- `league_name`: League name
- `player_positions`: Playing positions

## 🤝 Contributing

Contributions are welcome! Feel free to:
- Report bugs
- Suggest new features
- Submit pull requests

## 📧 Contact

For questions or feedback, please open an issue on GitHub.

## 🙏 Acknowledgments

- Data sourced from FIFA player databases
- Built with D3.js visualization library
- Icons by Font Awesome
- Fonts by Google Fonts

---

**Note**: This dashboard is designed for educational and analytical purposes. Player data is used for visualization and analysis only.
