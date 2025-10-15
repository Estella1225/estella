import os, sys, json, time, pathlib, io, ast
from datetime import datetime, timezone
import logging

from dotenv import load_dotenv
from pyrosm import get_data, OSM
import geopandas as gpd
import pandas as pd

# from geopy.geocoders import Nominatim
import psycopg2 


load_dotenv() 
# DATABASE_URL = os.getenv("DATABASE_URL")
DATABASE_HOSTNAME = os.getenv("DB_HOSTNAME")
DATABASE_NAME = os.getenv("DB_NAME")
DATABASE_USERNAME = os.getenv("DB_USERNAME")
DATABASE_PWD = os.getenv("DB_PWD")
DATABASE_PORT = os.getenv("DB_PORT")

ROOT = pathlib.Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
DATA_DIR.mkdir(exist_ok=True)
DOWNLOAD_DIR = ROOT/"backend_scrapers"/"data"/"osm"
COUNTRIES = ["cambodia"]


LOG_LEVEL = os.getenv("LOG_LEVEL", "INFO").upper()
logging.basicConfig(
    level=getattr(logging, LOG_LEVEL, logging.INFO),
    format="%(asctime)s %(levelname)s %(message)s",
)


# ──────────────────────────────────────────────────────────────────────────────
# Fetch from Overpass wrapper
# ──────────────────────────────────────────────────────────────────────────────
def fetch_overpassdataset():
    
    facilities_df = pd.DataFrame()

    #add more logic on where to store countries
    #add logic on deleting old data older than 6months, 1 month etc
    for country in COUNTRIES:
        fp = get_data(country, directory=f"{DOWNLOAD_DIR}")
        print("Data was downloaded to:", fp)

        #read from file
        osm = OSM(f"{DOWNLOAD_DIR}/{country}-latest.osm.pbf")

        #clinics and hospitals
        health_service_filter = {
            "amenity": ["clinic", "hospital", "doctors"],
            "healthcare": ["centre", "clinic", "hospital", "doctor", "optometrist"],
            "__": ["ophthalmology", "optometry", "eye", "vision", "retina", "cataract"],
            "medical_specialty": ["ophthalmology", "optometry", "eye"]
        }
        pois = osm.get_pois(custom_filter=health_service_filter)
       
        pois_df = pois.copy()
        pois_df["lon"] = pois.geometry.centroid.x
        pois_df["lat"] = pois.geometry.centroid.y
        pois_df["addr_country"] = country
        pois_df.drop(columns=["addr:country"],inplace=True)

        # pois_df.to_csv(f"{country}_hospital_output.csv")
        facilities_df = pd.concat([pois_df, facilities_df])
        
    return facilities_df

# ──────────────────────────────────────────────────────────────────────────────
# Helpers: tag parsing & field extraction
# ──────────────────────────────────────────────────────────────────────────────
def _parse_tags(x):
    if isinstance(x, dict):
        return x
    if pd.isna(x):
        return {}
    try:
        return json.loads(x)          # handles JSON format
    except Exception:
        try:
            return ast.literal_eval(x)  # handles Python-style strings
        except Exception:
            return {}
            
def _getname(tags):
    if not isinstance(tags, dict):  # skip NaN or wrong type
        return None
    
    #prefer exact keys first
    for k in ("name", "name:en", "official_name", "alt_name"):
        if k in tags and str(tags[k]).strip():
            return tags[k]
    # then any English variant name:en-*
    for k, v in tags.items():
        if k.startswith("name:en") and str(v).strip():
            return v
    # finally any name:* key
    for k, v in tags.items():
        if k.startswith("name:") and str(v).strip():
            return v
    return None 

def _getemergency(tags):
    if not isinstance(tags, dict):  # skip NaN or wrong type
        return False
    #prefer exact keys first
    if "emergency" in tags and str(tags["emergency"]).strip():
        return str(tags["emergency"]).strip().lower() == "yes"
    return False 
def _getmed_specialty(tags):
    if not isinstance(tags, dict):  # skip NaN or wrong type
        return None
    if "medical_specialty" in tags and str(tags["medical_specialty"]).strip():
        specialties = str(tags.get("medical_specialty", "")).strip().replace(";", ",").split(",")
        specialties = [s.strip() for s in specialties if s.strip()]  # clean blanks
        return specialties
    return None
    
def _gethealth_specialty(tags):
    if not isinstance(tags, dict):  # skip NaN or wrong type
        return None
    if "healthcare:speciality" in tags and str(tags["healthcare:speciality"]).strip():
        h_specialties = str(tags.get("healthcare:speciality", "")).strip().replace(";", ",").split(",")
        h_specialties = [s.strip() for s in h_specialties if s.strip()]  # clean blanks
        return h_specialties
    return None

def _getwebsite(tags):
    if not isinstance(tags, dict):  # skip NaN or wrong type
        return None
     #prefer exact keys first
    for k in ("contact:website", "website", "url"):
        if k in tags and str(tags[k]).strip():
            return tags[k]
    return None 

def _simple_tag(tags: dict, key: str):
    if not isinstance(tags, dict):
        return None
    v = tags.get(key)
    return str(v).strip() if v is not None and str(v).strip() else None

# ──────────────────────────────────────────────────────────────────────────────
# Normalization
# ──────────────────────────────────────────────────────────────────────────────
def normalize(dirty_df): 
    now_ts = datetime.now(timezone.utc)
    cleaned_healthfacility_df = dirty_df.copy()
     #rename
    cleaned_healthfacility_df = cleaned_healthfacility_df.rename(columns={'addr:city': 'addr_city','addr:housenumber':'addr_housenumber','addr:postcode':'addr_postcode','addr:street':'addr_street','building:levels':'building_levels'})

     # Ensure we have an 'id' column (OSM id)
    if "id" not in cleaned_healthfacility_df.columns:
        raise ValueError("Input dataframe must contain an 'id' column from OSM.")
    cleaned_healthfacility_df= cleaned_healthfacility_df.rename(columns={"id":"osm_id"})

    #set string tags to dict
    cleaned_healthfacility_df["tags"] = cleaned_healthfacility_df["tags"].apply(_parse_tags)

    #find name in tags
    cleaned_healthfacility_df["name"] = cleaned_healthfacility_df["name"].fillna(cleaned_healthfacility_df["tags"].apply(_getname))

    #find emergency facility via tags
    cleaned_healthfacility_df["emergency"] = cleaned_healthfacility_df["tags"].apply(_getemergency)

    #extract healthcare specialty
    cleaned_healthfacility_df["healthcare_speciality"] = cleaned_healthfacility_df["tags"].apply(_gethealth_specialty)

    #extract medical specialty
    cleaned_healthfacility_df["medical_specialty"] = cleaned_healthfacility_df["tags"].apply(_getmed_specialty)

    #get website
    cleaned_healthfacility_df["website"] = cleaned_healthfacility_df["website"].fillna(cleaned_healthfacility_df["tags"].apply(_getwebsite))

    # Address & building fields
    for col, tag_key in [
        ("addr_housenumber", "addr:housenumber"),
        ("addr_street", "addr:street"),
        ("addr_city", "addr:city"),
        ("addr_postcode", "addr:postcode"),
        ("building", "building"),
        ("building_levels", "building:levels"),
        ("amenity","amenity")
    ]:
        cleaned_healthfacility_df[col] = cleaned_healthfacility_df[col].fillna(
            cleaned_healthfacility_df["tags"].apply(lambda t: _simple_tag(t, tag_key))
        )

    #set scraping time
    cleaned_healthfacility_df["scraped_at"] = now_ts

    #drop unused cols
    cleaned_healthfacility_df = cleaned_healthfacility_df.drop(columns=['tags','visible','timestamp','version','changeset','email', 'opening_hours','operator','phone','internet_access','source','landuse','start_date','wikipedia','geometry','osm_type'])

   
    return cleaned_healthfacility_df

# ──────────────────────────────────────────────────────────────────────────────
# Postgres I/O
# ──────────────────────────────────────────────────────────────────────────────
def ensure_table(cur):
    cur.execute("""
    CREATE TABLE IF NOT EXISTS facilities (
        osm_id BIGINT PRIMARY KEY,
        name TEXT,
        lat DOUBLE PRECISION NOT NULL,
        lon DOUBLE PRECISION NOT NULL,
        addr_housenumber TEXT,
        addr_street VARCHAR(255),
        addr_city VARCHAR(100),
        addr_postcode VARCHAR(20),
        addr_country TEXT,
        building TEXT,
        building_levels TEXT,
        emergency BOOLEAN,
        website TEXT,
        amenity TEXT,
        healthcare_speciality TEXT,
        medical_specialty TEXT,
        scraped_at TIMESTAMPTZ
    );
    """)

def copy_df_to_staging(cur, df: pd.DataFrame, staging_table="_facilities_staging"):
    cur.execute(f"DROP TABLE IF EXISTS {staging_table};")
    cur.execute(f"""
        CREATE TEMP TABLE {staging_table} (
            osm_id BIGINT PRIMARY KEY,
            name TEXT,
            lat DOUBLE PRECISION NOT NULL,
            lon DOUBLE PRECISION NOT NULL,
            addr_housenumber TEXT,
            addr_street VARCHAR(255),
            addr_city VARCHAR(100),
            addr_postcode VARCHAR(20),
            addr_country TEXT,
            building TEXT,
            building_levels TEXT,
            emergency BOOLEAN,
            website TEXT,
            amenity TEXT,
            healthcare_speciality TEXT,
            medical_specialty TEXT,
            scraped_at TIMESTAMPTZ
        ) ON COMMIT DROP;
    """)

    # Ensure COPY column order matches table
    cols = [
        "osm_id", "name", "lat", "lon",
        "addr_housenumber", "addr_street", "addr_city", "addr_postcode", "addr_country",
        "building", "building_levels",
        "emergency",
        "website",
        "amenity",
        "healthcare_speciality", "medical_specialty",
        "scraped_at",
    ]

    df = df[cols].copy()

    # Serialize DataFrame to CSV buffer
    csv_buf = io.StringIO()
    df.to_csv(csv_buf, index=False, header=False, columns=cols)
    csv_buf.seek(0)

    cur.copy_expert(
        sql=f"COPY {staging_table} ({', '.join(cols)}) FROM STDIN WITH (FORMAT CSV)",
        file=csv_buf
    )

def upsert_postgres(df: pd.DataFrame):
    if df.empty:
        logging.info("No rows to upsert.")
        return

    conn = None
    try:
        conn = psycopg2.connect(
            host=DATABASE_HOSTNAME,
            dbname=DATABASE_NAME,
            user=DATABASE_USERNAME,
            password=DATABASE_PWD,
            port=DATABASE_PORT,
        )
        conn.autocommit = False
        with conn.cursor() as cur:
            ensure_table(cur)
            copy_df_to_staging(cur, df)

            upsert_sql = """
            INSERT INTO facilities AS f (
                osm_id, name, lat, lon,
                addr_housenumber, addr_street, addr_city, addr_postcode, addr_country,
                building, building_levels,
                emergency,
                website,
                amenity,
                healthcare_speciality, medical_specialty,
                scraped_at
            )
            SELECT
                s.osm_id, s.name, s.lat, s.lon,
                s.addr_housenumber, s.addr_street, s.addr_city, s.addr_postcode, s.addr_country,
                s.building, s.building_levels,
                s.emergency,
                s.website,
                s.amenity,
                s.healthcare_speciality, s.medical_specialty,
                s.scraped_at
            FROM _facilities_staging s
            ON CONFLICT (osm_id) DO UPDATE SET
                name                  = EXCLUDED.name,
                lat                   = EXCLUDED.lat,
                lon                   = EXCLUDED.lon,
                addr_housenumber      = EXCLUDED.addr_housenumber,
                addr_street           = EXCLUDED.addr_street,
                addr_city             = EXCLUDED.addr_city,
                addr_postcode         = EXCLUDED.addr_postcode,
                addr_country          = EXCLUDED.addr_country,
                building              = EXCLUDED.building,
                building_levels       = EXCLUDED.building_levels,
                emergency             = EXCLUDED.emergency,
                website               = EXCLUDED.website,
                amenity               = EXCLUDED.amenity,
                healthcare_speciality = EXCLUDED.healthcare_speciality,
                medical_specialty     = EXCLUDED.medical_specialty,
                scraped_at            = EXCLUDED.scraped_at
            ;
            """
            cur.execute(upsert_sql)
        conn.commit()
        logging.info("Upserted %d rows.", len(df))
    except Exception as e:
        if conn:
            conn.rollback()
        logging.exception("Upsert failed: %s", e)
        raise
    finally:
        if conn:
            conn.close()

# ──────────────────────────────────────────────────────────────────────────────
# Snapshot writer (logging in prod for traceability)
# ──────────────────────────────────────────────────────────────────────────────
def write_snapshot(df: pd.DataFrame):
    ts = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H%M%SZ")
    path = DATA_DIR / f"facilities_osm_{ts}.json"
    payload = {
        "meta": {"capturedAt": ts, "count": int(len(df)), "source": "osm_overpass"},
        "records": df.to_dict(orient="records"),
    }
    path.write_text(json.dumps(payload, indent=2, default=str))
    print(f"Wrote snapshot: {path.relative_to(ROOT)}")
    
# ──────────────────────────────────────────────────────────────────────────────
# main function
# ──────────────────────────────────────────────────────────────────────────────
def main():
    print("Fetching from Overpass…")
    raw_df = fetch_overpassdataset()
    print(f"Fetched {len(raw_df)} elements.")
    df = normalize(raw_df)
    print(f"Normalized to {len(df)} rows.")
    write_snapshot(df)
    upsert_postgres(df)
    print("Done.")

if __name__ == "__main__":
    t0 = time.time()
    main()
    print(f"Total time: {time.time()-t0:.1f}s")