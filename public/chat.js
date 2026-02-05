class TombolaChat {
    constructor(roomId, userName, isAdmin) {
        this.roomId = roomId;
        this.userName = userName;
        this.isAdmin = isAdmin;
        // Usa socket globale se già inizializzato (es. in admin-room), altrimenti ne crea uno nuovo
        this.socket = window.socket || io();

        this.isOpen = false;
        this.unreadCount = 0;

        this.initUI();
        this.setupSocket();
        this.setupEvents();
    }

    initUI() {
        // Rimuovi se già presente (evita duplicati su reload parziali)
        const existingContainer = document.getElementById('chatContainer');
        if (existingContainer) existingContainer.remove();
        const existingLauncher = document.getElementById('chatLauncher');
        if (existingLauncher) existingLauncher.remove();

        const body = document.body;

        // Container chat
        const chatContainer = document.createElement('div');
        chatContainer.id = 'chatContainer';
        chatContainer.innerHTML = `
            <div class="chat-header">
                <span>💬 Chat Stanza</span>
                <button onclick="window.tombolaChat.toggle()" style="background:none;border:none;color:white;font-size:1.2rem;cursor:pointer;">✖</button>
            </div>
            <div class="chat-messages" id="chatMessages"></div>
            <div class="chat-input-area">
                <input type="text" id="chatInput" placeholder="Scrivi un messaggio..." maxlength="200">
                <button id="chatSendBtn">➤</button>
            </div>
        `;

        // Bottone Apri
        const launcher = document.createElement('div');
        launcher.id = 'chatLauncher';
        launcher.onclick = () => this.toggle();
        launcher.innerHTML = `
            💬
            <div id="chatNotificationBadge">0</div>
        `;

        body.appendChild(chatContainer);
        body.appendChild(launcher);
    }

    setupSocket() {
        // Se la socket non è già nella room (potrebbe esserlo se la pagina l'ha già fatto)
        // Ma per sicurezza emettiamo join. Il server gestisce join multipli senza problemi.
        this.socket.emit('join_room', this.roomId);

        this.socket.on('receive_message', (msg) => {
            this.addMessage(msg);
            if (!this.isOpen) {
                this.unreadCount++;
                this.updateBadge();
            }
        });
    }

    setupEvents() {
        const input = document.getElementById('chatInput');
        const btn = document.getElementById('chatSendBtn');

        const send = () => {
            const text = input.value.trim();
            if (text) {
                this.socket.emit('send_message', {
                    roomId: this.roomId,
                    userName: this.userName,
                    message: text,
                    isAdmin: this.isAdmin
                });
                input.value = '';
            }
        };

        btn.onclick = send;
        input.onkeypress = (e) => {
            if (e.key === 'Enter') send();
        };
    }

    toggle() {
        this.isOpen = !this.isOpen;
        const container = document.getElementById('chatContainer');

        if (this.isOpen) {
            container.classList.add('open');
            this.unreadCount = 0;
            this.updateBadge();
            this.scrollToBottom();
            // Focus su mobile potrebbe aprire tastiera, stiamo attenti
            if (window.innerWidth > 500) document.getElementById('chatInput').focus();
        } else {
            container.classList.remove('open');
        }
    }

    updateBadge() {
        const badge = document.getElementById('chatNotificationBadge');
        badge.textContent = this.unreadCount;
        badge.style.opacity = this.unreadCount > 0 ? '1' : '0';
    }

    addMessage(msg) {
        const list = document.getElementById('chatMessages');
        const div = document.createElement('div');

        const isMine = msg.user_name === this.userName; // Nome semplice, in prod servirebbe ID univoco
        let typeClass = isMine ? 'mine' : 'others';
        if (msg.is_admin && !isMine) typeClass = 'admin'; // Admin distinto

        div.className = `message ${typeClass}`;

        // Se non è mio, mostra nome
        const authorHtml = !isMine ? `<div class="msg-author">${msg.is_admin ? '👑 ' : ''}${msg.user_name}</div>` : '';

        div.innerHTML = `
            ${authorHtml}
            <div class="msg-text">${this.escapeHtml(msg.message)}</div>
        `;

        list.appendChild(div);
        this.scrollToBottom();
    }

    scrollToBottom() {
        const list = document.getElementById('chatMessages');
        list.scrollTop = list.scrollHeight;
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Esporta globalmente per poterla istanziare
window.TombolaChat = TombolaChat;
