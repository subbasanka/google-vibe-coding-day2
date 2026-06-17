from flask import Flask, render_template, jsonify, request
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
import time

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache
_cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 600  # 10 minutes cache

def parse_release_notes(xml_content):
    root = ET.fromstring(xml_content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    
    entries = root.findall('atom:entry', ns)
    parsed_notes = []
    
    for entry in entries:
        title_elem = entry.find('atom:title', ns)
        date_str = title_elem.text if title_elem is not None else "Unknown Date"
        
        updated_elem = entry.find('atom:updated', ns)
        updated_str = updated_elem.text if updated_elem is not None else ""
        
        link_elem = entry.find('atom:link', ns)
        link_str = link_elem.attrib.get('href') if link_elem is not None else ""
        
        id_elem = entry.find('atom:id', ns)
        base_id = id_elem.text if id_elem is not None else f"note-{time.time()}"
        
        content_elem = entry.find('atom:content', ns)
        content_html = content_elem.text if content_elem is not None else ""
        
        # Parse the HTML content to split multiple updates within the same day
        sub_notes = split_content_html(content_html)
        
        for idx, sub_note in enumerate(sub_notes):
            # Generate a unique ID for each sub-note
            note_id = f"{base_id}_{idx}"
            parsed_notes.append({
                "id": note_id,
                "date": date_str,
                "updated": updated_str,
                "link": link_str,
                "type": sub_note["type"],
                "html": sub_note["html"],
                "text": sub_note["text"]
            })
            
    return parsed_notes

def split_content_html(html_content):
    if not html_content:
        return []
        
    soup = BeautifulSoup(html_content, 'html.parser')
    headings = soup.find_all(['h3', 'h4', 'h2'])
    
    if not headings:
        # If there are no headings, return the whole thing as an "Update"
        return [{
            "type": "Update",
            "html": str(soup),
            "text": soup.get_text().strip()
        }]
        
    items = []
    current_type = None
    current_elements = []
    
    # Iterate through direct children of soup
    for child in soup.contents:
        if child.name in ['h3', 'h4', 'h2']:
            if current_elements:
                # Save previous section
                html_snippet = "".join(str(el) for el in current_elements).strip()
                # Wrap with BeautifulSoup to clean up and get text
                sub_soup = BeautifulSoup(html_snippet, 'html.parser')
                text_snippet = sub_soup.get_text().strip()
                if html_snippet:
                    items.append({
                        "type": current_type or "Update",
                        "html": html_snippet,
                        "text": text_snippet
                    })
                current_elements = []
            current_type = child.get_text().strip()
        else:
            if child.name is not None or str(child).strip():
                current_elements.append(child)
                
    # Add final section
    if current_elements:
        html_snippet = "".join(str(el) for el in current_elements).strip()
        sub_soup = BeautifulSoup(html_snippet, 'html.parser')
        text_snippet = sub_soup.get_text().strip()
        if html_snippet:
            items.append({
                "type": current_type or "Update",
                "html": html_snippet,
                "text": text_snippet
            })
            
    # Fallback check if nothing parsed
    if not items:
        return [{
            "type": "Update",
            "html": str(soup),
            "text": soup.get_text().strip()
        }]
        
    return items

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    if force_refresh or not _cache["data"] or (now - _cache["last_fetched"]) > CACHE_DURATION:
        try:
            response = requests.get(FEED_URL, timeout=15)
            response.raise_for_status()
            notes = parse_release_notes(response.content)
            
            _cache["data"] = notes
            _cache["last_fetched"] = now
            return jsonify({
                "success": True,
                "source": "network" if force_refresh or not _cache["data"] else "cache",
                "notes": notes
            })
        except Exception as e:
            # If fetch fails but we have cached data, return the cache with a warning
            if _cache["data"]:
                return jsonify({
                    "success": True,
                    "source": "cache_fallback",
                    "error": str(e),
                    "notes": _cache["data"]
                })
            return jsonify({
                "success": False,
                "error": f"Failed to fetch release notes: {str(e)}"
            }), 500
    else:
        return jsonify({
            "success": True,
            "source": "cache",
            "notes": _cache["data"]
        })

if __name__ == '__main__':
    app.run(host='127.0.0.1', port=5000, debug=True)
