// BQNotes App Core Logic

document.addEventListener('DOMContentLoaded', () => {
    // State Variables
    let allNotes = [];
    let selectedNote = null;
    let currentTypeFilter = 'all';
    let searchQuery = '';
    
    // DOM Elements
    const refreshBtn = document.getElementById('refreshBtn');
    const searchInput = document.getElementById('searchInput');
    const cacheStatus = document.getElementById('cacheStatus');
    const notesCount = document.getElementById('notesCount');
    
    const loadingState = document.getElementById('loadingState');
    const errorState = document.getElementById('errorState');
    const errorMessage = document.getElementById('errorMessage');
    const emptyState = document.getElementById('emptyState');
    const retryBtn = document.getElementById('retryBtn');
    const notesFeed = document.getElementById('notesFeed');
    
    // Composer Elements
    const composerPlaceholder = document.getElementById('composerPlaceholder');
    const composerBody = document.getElementById('composerBody');
    const selectedDate = document.getElementById('selectedDate');
    const selectedBadge = document.getElementById('selectedBadge');
    const selectedText = document.getElementById('selectedText');
    const tweetContent = document.getElementById('tweetContent');
    const tweetCharCount = document.getElementById('tweetCharCount');
    const charProgressBar = document.getElementById('charProgressBar');
    const resetTweetBtn = document.getElementById('resetTweetBtn');
    const tweetBtn = document.getElementById('tweetBtn');
    const twitterPreviewText = document.getElementById('twitterPreviewText');
    const autoTruncate = document.getElementById('autoTruncate');
    
    // Filter Buttons
    const filterButtons = document.querySelectorAll('.filter-btn');

    // 1. Fetch Release Notes from API
    async function fetchNotes(refresh = false) {
        showLoadingState();
        setRefreshButtonSpinning(true);
        
        try {
            const url = `/api/notes${refresh ? '?refresh=true' : ''}`;
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`Server returned status code: ${response.status}`);
            }
            
            const result = await response.json();
            if (!result.success) {
                throw new Error(result.error || 'Failed to fetch release notes.');
            }
            
            allNotes = result.notes;
            updateCacheStatus(result.source, result.last_fetched);
            applyFiltersAndRender();
            
        } catch (error) {
            console.error('Fetch Error:', error);
            showErrorState(error.message);
        } finally {
            setRefreshButtonSpinning(false);
        }
    }
    
    // 2. Helper UI state management
    function showLoadingState() {
        loadingState.classList.remove('hidden');
        notesFeed.classList.add('hidden');
        errorState.classList.add('hidden');
        emptyState.classList.add('hidden');
    }
    
    function showErrorState(msg) {
        loadingState.classList.add('hidden');
        notesFeed.classList.add('hidden');
        errorState.classList.remove('hidden');
        emptyState.classList.add('hidden');
        errorMessage.textContent = msg;
    }
    
    function showFeedState() {
        loadingState.classList.add('hidden');
        notesFeed.classList.remove('hidden');
        errorState.classList.add('hidden');
        emptyState.classList.add('hidden');
    }
    
    function showEmptyState() {
        loadingState.classList.add('hidden');
        notesFeed.classList.add('hidden');
        errorState.classList.add('hidden');
        emptyState.classList.remove('hidden');
    }
    
    function setRefreshButtonSpinning(isSpinning) {
        const icon = refreshBtn.querySelector('.spinner-icon');
        if (isSpinning) {
            icon.classList.add('spinning');
            refreshBtn.disabled = true;
        } else {
            icon.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }
    
    function updateCacheStatus(source) {
        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        if (source === 'cache') {
            cacheStatus.textContent = `Cached (Updated at ${now})`;
        } else if (source === 'network') {
            cacheStatus.textContent = `Live Feed (Updated at ${now})`;
        } else if (source === 'cache_fallback') {
            cacheStatus.textContent = `Offline Mode (Using Cache)`;
        } else {
            cacheStatus.textContent = `Updated at ${now}`;
        }
    }
    
    // 3. Filtering & Rendering Logic
    function mapTypeToClass(type) {
        const t = type.toLowerCase();
        if (t.includes('feature')) return 'feature';
        if (t.includes('announcement')) return 'announcement';
        if (t.includes('deprecat')) return 'deprecation';
        return 'other';
    }
    
    function applyFiltersAndRender() {
        let filtered = allNotes;
        
        // Apply category filter
        if (currentTypeFilter !== 'all') {
            filtered = filtered.filter(note => {
                const mappedClass = mapTypeToClass(note.type);
                return mappedClass === currentTypeFilter;
            });
        }
        
        // Apply search query filter
        if (searchQuery.trim() !== '') {
            const query = searchQuery.toLowerCase().trim();
            filtered = filtered.filter(note => {
                return (
                    note.title?.toLowerCase().includes(query) ||
                    note.type?.toLowerCase().includes(query) ||
                    note.date?.toLowerCase().includes(query) ||
                    note.text?.toLowerCase().includes(query)
                );
            });
        }
        
        notesCount.textContent = `${filtered.length} updates`;
        
        if (filtered.length === 0) {
            showEmptyState();
        } else {
            showFeedState();
            renderNotesList(filtered);
        }
    }
    
    function renderNotesList(notes) {
        notesFeed.innerHTML = '';
        
        notes.forEach(note => {
            const noteClass = mapTypeToClass(note.type);
            const card = document.createElement('div');
            card.className = `note-card ${noteClass}`;
            if (selectedNote && selectedNote.id === note.id) {
                card.classList.add('selected');
            }
            
            // Note Card HTML structure
            card.innerHTML = `
                <div class="note-header">
                    <div class="note-meta">
                        <span class="note-date">${note.date}</span>
                        <span class="badge ${noteClass}">${note.type}</span>
                    </div>
                    <button class="card-tweet-action" title="Prepare Tweet">
                        <i data-lucide="twitter" style="width: 14px; height: 14px;"></i>
                        <span>Draft Tweet</span>
                    </button>
                </div>
                <div class="note-body">
                    ${note.html}
                </div>
            `;
            
            // Set up click interactions
            card.addEventListener('click', (e) => {
                // If they clicked the tweet action button directly or anything inside, it still selects
                selectNote(note);
                highlightSelectedCard(card);
            });
            
            notesFeed.appendChild(card);
        });
        
        // Create icons using lucide
        lucide.createIcons();
    }
    
    function highlightSelectedCard(selectedCard) {
        const cards = document.querySelectorAll('.note-card');
        cards.forEach(c => c.classList.remove('selected'));
        selectedCard.classList.add('selected');
    }
    
    // 4. Selection & Tweet Customization Logic
    function selectNote(note) {
        selectedNote = note;
        
        // UI Updates
        composerPlaceholder.classList.add('hidden');
        composerBody.classList.remove('hidden');
        
        selectedDate.textContent = note.date;
        selectedBadge.textContent = note.type;
        selectedBadge.className = `badge ${mapTypeToClass(note.type)}`;
        selectedText.textContent = note.text;
        
        // Initialize Default Tweet Content
        resetTweetContent();
    }
    
    function generateDefaultTweetText(note) {
        const date = note.date;
        const type = note.type;
        const rawText = note.text;
        const link = note.link;
        
        // Build base strings
        const prefix = `BigQuery Release (${date}) - ${type}: "`;
        const suffix = `"\n\nSource: ${link}`;
        
        // If autoTruncate is checked, truncate the description snippet
        const maxDescLength = 280 - prefix.length - suffix.length;
        
        let desc = rawText;
        if (autoTruncate.checked && desc.length > maxDescLength) {
            // Keep room for ellipsis
            desc = desc.substring(0, maxDescLength - 3) + "...";
        }
        
        return `${prefix}${desc}${suffix}`;
    }
    
    function resetTweetContent() {
        if (!selectedNote) return;
        
        const defaultText = generateDefaultTweetText(selectedNote);
        tweetContent.value = defaultText;
        updateTweetStats();
    }
    
    function updateTweetStats() {
        const text = tweetContent.value;
        const count = text.length;
        
        tweetCharCount.textContent = `${count} / 280`;
        
        // Calculate progress percentage (cap at 100)
        const percentage = Math.min((count / 280) * 100, 100);
        charProgressBar.style.width = `${percentage}%`;
        
        // Progress bar colors
        charProgressBar.className = 'progress-bar';
        if (count > 280) {
            charProgressBar.classList.add('danger');
            tweetCharCount.style.color = '#ef4444';
        } else if (count > 260) {
            charProgressBar.classList.add('warning');
            tweetCharCount.style.color = 'var(--color-deprecation)';
        } else {
            tweetCharCount.style.color = 'var(--text-muted)';
        }
        
        // Update live Twitter preview
        twitterPreviewText.textContent = text;
    }
    
    // 5. Event Listeners
    
    // Refresh Button Event
    refreshBtn.addEventListener('click', () => {
        fetchNotes(true);
    });
    
    // Retry Button Event on error state
    retryBtn.addEventListener('click', () => {
        fetchNotes(true);
    });
    
    // Search input filters
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value;
        applyFiltersAndRender();
    });
    
    // Filters buttons clicking
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            filterButtons.forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            currentTypeFilter = btn.getAttribute('data-type');
            applyFiltersAndRender();
        });
    });
    
    // Real-time Text Area Updates
    tweetContent.addEventListener('input', updateTweetStats);
    
    // Reset Tweet Button
    resetTweetBtn.addEventListener('click', resetTweetContent);
    
    // Auto Truncate Checkbox Toggle
    autoTruncate.addEventListener('change', resetTweetContent);
    
    // Send / Tweet Action
    tweetBtn.addEventListener('click', () => {
        if (!tweetContent.value.trim()) return;
        
        const text = tweetContent.value;
        const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(url, '_blank');
    });
    
    // Initial Load
    fetchNotes(false);
});
