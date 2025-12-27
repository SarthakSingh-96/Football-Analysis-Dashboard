from flask import Flask, jsonify, send_from_directory, request
import pandas as pd
import os
import numpy as np
from datetime import datetime
from flask_cors import CORS  # Import CORS

app = Flask(__name__, static_folder='.')
CORS(app)  # Enable CORS for all routes

# Update the path to use a relative path instead of absolute
DATA_FILE = 'male_players.csv'  # Changed to relative path

def load_data():
    try:
        if not os.path.exists(DATA_FILE):
            print(f"Error: {DATA_FILE} not found. Please ensure the file exists in the correct location.")
            print(f"Current working directory: {os.getcwd()}")
            return pd.DataFrame()  # Return empty DataFrame if file not found
            
        # Use low_memory=False to address the DtypeWarning
        df = pd.read_csv(DATA_FILE, low_memory=False)
        print(f"Successfully loaded {len(df)} rows from {DATA_FILE}")
        
        # Print columns for debugging
        print(f"Columns in dataset: {df.columns.tolist()}")
        
        # Process fifa_version column
        if 'fifa_version' in df.columns:
            print(f"fifa_version sample values: {df['fifa_version'].head(10).tolist()}")
            
            try:
                df['year'] = df['fifa_version'].astype(float).astype(int) + 2000
                print(f"Created year column with values: {sorted(df['year'].unique().tolist())}")
            except Exception as e:
                print(f"Error converting fifa_version to year: {e}")
                # Alternative approach: just use the fifa_version values directly
                df['year'] = df['fifa_version'].astype(float).astype(int)
                print(f"Using fifa_version values directly as year: {sorted(df['year'].unique().tolist())}")
        else:
            print("Warning: fifa_version column not found in dataset")
            if 'year' not in df.columns:
                print("Error: No year column found. Using default year range.")
                df['year'] = 2023  # Default to a reasonable year
        
        # Fill missing numerical values with appropriate defaults
        numerical_cols = [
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
        ]
        
        for col in numerical_cols:
            if col in df.columns:
                df[col] = pd.to_numeric(df[col], errors='coerce')
                df[col] = df[col].fillna(df[col].median() if not df[col].isnull().all() else 0)
        
        # Ensure required columns exist
        if 'player_positions' not in df.columns and 'position' in df.columns:
            df['player_positions'] = df['position']
            
        # Make sure preferred_foot is properly formatted
        if 'preferred_foot' in df.columns:
            df['preferred_foot'] = df['preferred_foot'].fillna('Right')
        
        # Ensure all needed string columns are actually strings
        string_cols = ['short_name', 'long_name', 'player_positions', 'preferred_foot', 
                      'nationality_name', 'club_name', 'league_name']
        for col in string_cols:
            if col in df.columns:
                df[col] = df[col].astype(str)

        df = df.where(pd.notnull(df), None)
        
        # Print unique years for debugging
        print(f"Unique years in processed dataset: {sorted(df['year'].unique().tolist())}")
        
        return df
    except Exception as e:
        print(f"Error loading data from {DATA_FILE}: {e}")
        print(f"Current working directory: {os.getcwd()}")
        print("Please ensure the dataset file exists and is correctly formatted.")
        import traceback
        traceback.print_exc()
        return pd.DataFrame()  # Return empty DataFrame in case of error

@app.route('/')
def index():
    return send_from_directory('.', 'index.html')

@app.route('/styles.css')
def styles():
    return send_from_directory('.', 'styles.css')

@app.route('/dashboard.js')
def dashboard_js():
    return send_from_directory('.', 'dashboard.js')

@app.route('/api/football-data')
def get_football_data():
    # Get query parameters for filtering
    year_min = request.args.get('year_min', '2015')
    year_max = request.args.get('year_max', '2025')
    limit = request.args.get('limit', None)
    page = request.args.get('page', '1')
    per_page = request.args.get('per_page', '70000')
    
    try:
        year_min = int(year_min)
        year_max = int(year_max)
        page = int(page)
        per_page = int(per_page)
        if limit:
            limit = int(limit)
    except ValueError:
        year_min = 2015
        year_max = 2025
        page = 1
        per_page = 70000
        limit = None
    
    # Calculate offset for pagination
    offset = (page - 1) * per_page
    
    # Load data once and cache it for better performance
    global df_cache
    if 'df_cache' not in globals() or df_cache is None or df_cache.empty:
        df_cache = load_data()
    
    df = df_cache
    
    if df.empty:
        return jsonify({'error': 'Could not load data. Please ensure the dataset file exists.'}), 500
    
    # Add debugging information
    print(f"Year range filter: {year_min}-{year_max}")
    print(f"Total rows before filtering: {len(df)}")
    print(f"Year column values: {sorted(df['year'].unique().tolist())}")
    
    # Filter by year range
    df_filtered = df[(df['year'] >= year_min) & (df['year'] <= year_max)]
    
    print(f"Rows after year filtering: {len(df_filtered)}")
    
    # Check if we have any data after filtering
    if df_filtered.empty:
        # Adjust the filter range to match available data
        available_years = sorted(df['year'].unique().tolist())
        if available_years:
            # Use the available year range instead
            print(f"No data in requested range. Using available years: {min(available_years)}-{max(available_years)}")
            df_filtered = df.copy()  # Use all available data
        else:
            data = df_filtered.to_dict(orient='records')
            return jsonify({
                'error': 'No data matches the filter criteria.',
                'debug_info': {
                    'total_rows': len(df),
                    'year_min': year_min,
                    'year_max': year_max,
                    'year_values': sorted(df['year'].unique().tolist())
                }
            }), 200
    
    # Apply pagination
    total_records = len(df_filtered)
    
    # Apply limit if specified (overrides pagination)
    if limit:
        df_filtered = df_filtered.head(limit)
    else:
        df_filtered = df_filtered.iloc[offset:offset+per_page]
    
    # Convert DataFrame to list of dictionaries
    data = df_filtered.to_dict(orient='records')
    
    # Return with pagination metadata
    return jsonify({
        'data': data,
        'total': total_records,
        'page': page,
        'per_page': per_page,
        'total_pages': (total_records + per_page - 1) // per_page
    })

@app.route('/api/years')
def get_available_years():
    # Load data once and cache it for better performance
    global df_cache
    if 'df_cache' not in globals() or df_cache is None or df_cache.empty:
        df_cache = load_data()
    
    df = df_cache
    
    if df.empty:
        return jsonify({'error': 'Could not load data. Please ensure the dataset file exists.'}), 500
        
    years = sorted(df['year'].unique().tolist())
    print(f"Available years: {years}")
    return jsonify(years)

@app.route('/api/stats')
def get_stats():
    # Load data once and cache it for better performance
    global df_cache
    if 'df_cache' not in globals() or df_cache is None or df_cache.empty:
        df_cache = load_data()
    
    df = df_cache
    
    if df.empty:
        return jsonify({'error': 'Could not load data. Please ensure the dataset file exists.'}), 500
        
    stats = {
        'total_players': len(df),
        'years_available': sorted(df['year'].unique().tolist()),
        'leagues': df['league_name'].nunique(),
        'nationalities': df['nationality_name'].nunique(),
        'clubs': df['club_name'].nunique(),
        'avg_overall': float(df['overall'].mean()),
        'max_overall': int(df['overall'].max()),
        'min_overall': int(df['overall'].min()),
        'left_footed': int(df[df['preferred_foot'] == 'Left'].shape[0]),
        'right_footed': int(df[df['preferred_foot'] == 'Right'].shape[0]),
        'top_countries': df['nationality_name'].value_counts().head(5).to_dict(),
        'top_leagues': df['league_name'].value_counts().head(5).to_dict(),
        'skill_distribution': {
            'avg_pace': float(df['pace'].mean()),
            'avg_shooting': float(df['shooting'].mean()),
            'avg_passing': float(df['passing'].mean()),
            'avg_dribbling': float(df['dribbling'].mean()),
            'avg_defending': float(df['defending'].mean()),
            'avg_physic': float(df['physic'].mean()),
        }
    }
    
    return jsonify(stats)

@app.route('/api/advanced-stats')
def get_advanced_stats():
    """
    Provides more detailed statistics using the additional columns
    in the expanded dataset
    """
    # Load data once and cache it for better performance
    global df_cache
    if 'df_cache' not in globals() or df_cache is None or df_cache.empty:
        df_cache = load_data()
    
    df = df_cache
    
    if df.empty:
        return jsonify({'error': 'Could not load data. Please ensure the dataset file exists.'}), 500
    
    # Get advanced skill stats
    advanced_stats = {
        'attacking': {
            'crossing': float(df['attacking_crossing'].mean()),
            'finishing': float(df['attacking_finishing'].mean()),
            'heading': float(df['attacking_heading_accuracy'].mean()),
            'short_passing': float(df['attacking_short_passing'].mean()),
            'volleys': float(df['attacking_volleys'].mean()),
        },
        'skill': {
            'dribbling': float(df['skill_dribbling'].mean()),
            'curve': float(df['skill_curve'].mean()),
            'fk_accuracy': float(df['skill_fk_accuracy'].mean()),
            'long_passing': float(df['skill_long_passing'].mean()),
            'ball_control': float(df['skill_ball_control'].mean()),
        },
        'movement': {
            'acceleration': float(df['movement_acceleration'].mean()),
            'sprint_speed': float(df['movement_sprint_speed'].mean()),
            'agility': float(df['movement_agility'].mean()),
            'reactions': float(df['movement_reactions'].mean()),
            'balance': float(df['movement_balance'].mean()),
        },
        'power': {
            'shot_power': float(df['power_shot_power'].mean()),
            'jumping': float(df['power_jumping'].mean()),
            'stamina': float(df['power_stamina'].mean()),
            'strength': float(df['power_strength'].mean()),
            'long_shots': float(df['power_long_shots'].mean()),
        },
        'mentality': {
            'aggression': float(df['mentality_aggression'].mean()),
            'interceptions': float(df['mentality_interceptions'].mean()),
            'positioning': float(df['mentality_positioning'].mean()),
            'vision': float(df['mentality_vision'].mean()),
            'penalties': float(df['mentality_penalties'].mean()),
            'composure': float(df['mentality_composure'].mean()),
        },
        'defending': {
            'marking': float(df['defending_marking_awareness'].mean()),
            'standing_tackle': float(df['defending_standing_tackle'].mean()),
            'sliding_tackle': float(df['defending_sliding_tackle'].mean()),
        },
        'goalkeeping': {
            'diving': float(df['goalkeeping_diving'].mean()),
            'handling': float(df['goalkeeping_handling'].mean()),
            'kicking': float(df['goalkeeping_kicking'].mean()),
            'positioning': float(df['goalkeeping_positioning'].mean()),
            'reflexes': float(df['goalkeeping_reflexes'].mean()),
            'speed': float(df['goalkeeping_speed'].mean()),
        }
    }
    
    # Get body type distribution
    if 'body_type' in df.columns:
        advanced_stats['body_types'] = df['body_type'].value_counts().head(10).to_dict()
    
    # Get work rate distribution
    if 'work_rate' in df.columns:
        advanced_stats['work_rates'] = df['work_rate'].value_counts().head(10).to_dict()
    
    # Get player traits if available
    if 'player_traits' in df.columns:
        # Extract individual traits from the trait string and count occurrences
        all_traits = []
        for traits_str in df['player_traits'].dropna():
            if isinstance(traits_str, str):
                traits_list = traits_str.split(',')
                all_traits.extend([trait.strip() for trait in traits_list])
        
        if all_traits:
            from collections import Counter
            top_traits = dict(Counter(all_traits).most_common(10))
            advanced_stats['top_traits'] = top_traits
    return jsonify(advanced_stats)

@app.route('/api/filter-options')
def get_filter_options():
    """Returns options for filters shown in the UI"""
    # Load data once and cache it for better performance
    global df_cache
    if 'df_cache' not in globals() or df_cache is None or df_cache.empty:
        df_cache = load_data()
    
    df = df_cache
    
    if df.empty:
        return jsonify({'error': 'Could not load data. Please ensure the dataset file exists.'}), 500
    
    options = {
        'countries': sorted(df['nationality_name'].unique().tolist()),
        'leagues': sorted(df['league_name'].unique().tolist()),
        'positions': sorted(list(set(pos for pos_list in df['player_positions'].dropna() 
                                   for pos in pos_list.split(',')))),
        'feet': sorted(df['preferred_foot'].unique().tolist()),
        'age_range': [int(df['age'].min()), int(df['age'].max())],
        'height_range': [int(df['height_cm'].min()), int(df['height_cm'].max())],
        'years': sorted(df['year'].unique().tolist())
    }
    
    return jsonify(options)

@app.route('/player-silhouette.png')  
def player_silhouette():
    # Return a default silhouette image if available
    try:
        return send_from_directory('.', 'player-silhouette.png')
    except:
        # Create a simple silhouette if the image doesn't exist
        from flask import Response
        from io import BytesIO
        from PIL import Image, ImageDraw
        
        img = Image.new('RGBA', (100, 200), (255, 255, 255, 0))
        draw = ImageDraw.Draw(img)
        
        # Draw a simple silhouette
        draw.ellipse((35, 10, 65, 40), fill=(0, 0, 0))  # Head
        draw.rectangle((45, 40, 55, 100), fill=(0, 0, 0))  # Body
        draw.rectangle((35, 60, 45, 120), fill=(0, 0, 0))  # Left leg
        draw.rectangle((55, 60, 65, 120), fill=(0, 0, 0))  # Right leg
        draw.rectangle((25, 50, 35, 90), fill=(0, 0, 0))  # Left arm
        draw.rectangle((65, 50, 75, 90), fill=(0, 0, 0))  # Right arm
        
        buffer = BytesIO()
        img.save(buffer, format='PNG')
        buffer.seek(0)
        
        return Response(buffer.getvalue(), mimetype='image/png')

@app.route('/api/test')
def test_api():
    """Simple endpoint to test if API is working"""
    return jsonify({
        'status': 'success',
        'message': 'API is working',
        'timestamp': str(datetime.now())
    })

# Initialize global cache variable
df_cache = None

if __name__ == '__main__':
    # Check if data file exists and provide a clear error if not
    if not os.path.exists(DATA_FILE):
        print(f"ERROR: Data file {DATA_FILE} not found.")
        print(f"Please ensure the file '{DATA_FILE}' exists in the current directory: {os.getcwd()}")
        print("The application will start but will return errors until the data file is available.")
    
    # Pre-load data into cache
    df_cache = load_data()
    
    app.run(debug=True, host='0.0.0.0', port=5000)
