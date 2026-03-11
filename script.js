document.addEventListener('DOMContentLoaded', () => {
    const toggleBtn = document.getElementById('direction-toggle');
    const langEn = document.getElementById('lang-en');
    const langFi = document.getElementById('lang-fi');
    const micBtn = document.getElementById('mic-btn');
    const statusText = document.getElementById('status-text');
    const statusIndicator = document.getElementById('status-indicator');
    const inputLangTitle = document.getElementById('input-lang-title');
    const outputLangTitle = document.getElementById('output-lang-title');
    const originalTextDiv = document.getElementById('original-text');
    const translatedTextDiv = document.getElementById('translated-text');

    let isEnglishToFinnish = true;
    let isListening = false;
    let recognition = null;
    let finalTranscript = '';
    let translateTimeout = null;

    // Translation cache to avoid redundant API calls
    const translationCache = new Map();

    // Check for browser support
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
        alert('Your browser does not support the Web Speech API. Please use Google Chrome or Microsoft Edge.');
        micBtn.disabled = true;
        statusText.innerText = 'Browser not supported';
        return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    function initRecognition() {
        if (recognition) {
            recognition.stop();
        }

        recognition = new SpeechRecognition();
        recognition.continuous = true;
        recognition.interimResults = true;
        
        // Set language based on toggle
        recognition.lang = isEnglishToFinnish ? 'en-US' : 'fi-FI';

        recognition.onstart = () => {
            isListening = true;
            micBtn.classList.add('listening');
            statusIndicator.classList.add('listening');
            statusText.innerText = 'Listening... Speak now';
        };

        recognition.onresult = (event) => {
            let interimTranscript = '';
            
            for (let i = event.resultIndex; i < event.results.length; i++) {
                const transcript = event.results[i][0].transcript;
                if (event.results[i].isFinal) {
                    finalTranscript += transcript + ' ';
                    // Translate final immediately
                    translateText(finalTranscript, true);
                } else {
                    interimTranscript += transcript;
                }
            }

            // Update UI with final and interim
            updateOriginalText(finalTranscript, interimTranscript);
            
            // Translate interim if we have something, but debounce to not spam API
            if (interimTranscript.trim().length > 0) {
                clearTimeout(translateTimeout);
                translateTimeout = setTimeout(() => {
                    translateText(finalTranscript + interimTranscript, false);
                }, 400); // 400ms latency for interim translation for "no latency" feel
            }
        };

        recognition.onerror = (event) => {
            console.error('Speech recognition error', event.error);
            if (event.error === 'not-allowed') {
                isListening = false;
                updateUIState();
                statusText.innerText = 'Microphone access denied';
            }
        };

        recognition.onend = () => {
            // Automatically restart if supposed to be listening
            if (isListening) {
                try {
                    recognition.start();
                } catch(e) {
                    console.error("Restart error", e);
                }
            } else {
                updateUIState();
            }
        };
    }

    async function translateText(text, isFinal) {
        if (!text || text.trim() === '') return;

        const sourceLang = isEnglishToFinnish ? 'en' : 'fi';
        const targetLang = isEnglishToFinnish ? 'fi' : 'en';
        
        const cacheKey = `${text}_${sourceLang}_${targetLang}`;
        if (translationCache.has(cacheKey)) {
            updateTranslatedText(translationCache.get(cacheKey), !isFinal);
            return;
        }

        try {
            // Using Google Translate free API endpoint
            const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${sourceLang}&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
            const response = await fetch(url);
            const data = await response.json();
            
            // Extract translated text
            let translated = '';
            if (data && data[0]) {
                data[0].forEach(item => {
                    if (item[0]) translated += item[0];
                });
            }

            if (isFinal) {
                translationCache.set(cacheKey, translated);
            }
            
            updateTranslatedText(translated, !isFinal);
        } catch (error) {
            console.error('Translation error:', error);
            if (isFinal) {
                updateTranslatedText('Error translating text. Retrying...', true);
            }
        }
    }

    function updateOriginalText(final, interim) {
        if (final === '' && interim === '') {
            originalTextDiv.innerHTML = '<span class="placeholder">Awaiting voice input...</span>';
            return;
        }
        
        let html = '';
        if (final) {
            html += `<span>${final}</span>`;
        }
        if (interim) {
            html += `<span class="interim">${interim}</span>`;
        }
        originalTextDiv.innerHTML = html;
        originalTextDiv.scrollTop = originalTextDiv.scrollHeight;
    }

    function updateTranslatedText(text, isInterim) {
        if (!text) {
            translatedTextDiv.innerHTML = '<span class="placeholder">Translation will appear here instantly...</span>';
            return;
        }

        const className = isInterim ? 'interim' : '';
        translatedTextDiv.innerHTML = `<span class="${className}">${text}</span>`;
        translatedTextDiv.scrollTop = translatedTextDiv.scrollHeight;
    }

    function updateUIState() {
        if (isListening) {
            micBtn.classList.add('listening');
            statusIndicator.classList.add('listening');
            statusText.innerText = 'Listening... Speak now';
        } else {
            micBtn.classList.remove('listening');
            statusIndicator.classList.remove('listening');
            statusText.innerText = 'Click mic to start';
        }
    }

    function toggleLanguage() {
        const wasRecording = isListening;
        
        if (wasRecording) {
            recognition.stop();
            isListening = false;
        }

        isEnglishToFinnish = !toggleBtn.checked;

        if (isEnglishToFinnish) {
            langEn.classList.add('active');
            langFi.classList.remove('active');
            inputLangTitle.innerText = 'English (Listening...)';
            outputLangTitle.innerText = 'Finnish (Translation)';
        } else {
            langFi.classList.add('active');
            langEn.classList.remove('active');
            inputLangTitle.innerText = 'Finnish (Listening...)';
            outputLangTitle.innerText = 'English (Translation)';
        }

        // Clear text on switch
        finalTranscript = '';
        updateOriginalText('', '');
        translatedTextDiv.innerHTML = '<span class="placeholder">Translation will appear here instantly...</span>';

        initRecognition();
        
        if (wasRecording) {
            setTimeout(() => {
                recognition.start();
            }, 300);
        }
    }

    toggleBtn.addEventListener('change', toggleLanguage);

    micBtn.addEventListener('click', () => {
        if (isListening) {
            isListening = false;
            recognition.stop();
        } else {
            finalTranscript = '';
            updateOriginalText('', '');
            translatedTextDiv.innerHTML = '<span class="placeholder">Translation will appear here instantly...</span>';
            try {
                recognition.start();
            } catch(e) {
                console.error(e);
            }
        }
    });

    initRecognition();
});
