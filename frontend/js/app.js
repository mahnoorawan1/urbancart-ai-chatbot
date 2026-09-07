const API_URL = "https://urbancart-ai-shopping-and-customer.onrender.com/chat";

const chatBody = document.getElementById("chatBody");
const messageInput = document.getElementById("messageInput");
const sendBtn = document.getElementById("sendBtn");
const themeToggle = document.getElementById("themeToggle");

const PRODUCT_CATALOG = [
    { id: 1, name: "Acer Nitro V15", price: 799, category: "Laptop", brand: "Acer" },
    { id: 2, name: "HP Pavilion 15", price: 699, category: "Laptop", brand: "HP" },
    { id: 3, name: "Sony WH-CH720N", price: 129, category: "Headphones", brand: "Sony" },
    { id: 4, name: "Apple AirPods Pro", price: 249, category: "Earbuds", brand: "Apple" },
    { id: 5, name: "Logitech MX Master 3S", price: 99, category: "Mouse", brand: "Logitech" }
];

const CART_STORAGE_KEY = "urbancart-demo-cart";
const CART_LOG_KEY = "urbancart-demo-cart-log";
const CHAT_LOG_KEY = "urbancart-demo-chat-log";
const ABANDONMENT_TIMEOUT = 30 * 1000;

const cartPanel = document.getElementById("cartPanel");
const cartButton = document.getElementById("cartButton");
const closeCartButton = document.getElementById("closeCart");
const cartCount = document.getElementById("cartCount");
const cartItems = document.getElementById("cartItems");
const cartSubtotal = document.getElementById("cartSubtotal");
const cartItemCount = document.getElementById("cartItemCount");
const checkoutButton = document.getElementById("checkoutButton");
const continueShoppingButton = document.getElementById("continueShoppingButton");
const recoveryBanner = document.getElementById("recoveryBanner");
const returnToCartButton = document.getElementById("returnToCartButton");
const dismissRecoveryButton = document.getElementById("dismissRecoveryButton");
const catalogGrid = document.getElementById("catalogGrid");

window.__urbancartAbandonmentTimer = null;

function formatCurrency(amount) {
    return new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD"
    }).format(amount);
}

function getCartState() {
    try {
        const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "null");
        if (!saved || !Array.isArray(saved.items)) {
            return { items: [], status: "active" };
        }
        return saved;
    }
    catch (error) {
        return { items: [], status: "active" };
    }
}

function persistCartState(state) {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
    renderCart();
}

function getCartEvents() {
    try {
        return JSON.parse(localStorage.getItem(CART_LOG_KEY) || "[]");
    }
    catch (error) {
        return [];
    }
}

function persistCartEvents(events) {
    localStorage.setItem(CART_LOG_KEY, JSON.stringify(events.slice(0, 20)));
}

function recordChatEvent(message, response) {
    try {
        const events = JSON.parse(localStorage.getItem(CHAT_LOG_KEY) || "[]");
        const category = response.type === "human_handoff"
            ? "Human Handoff"
            : response.type === "order_tracking"
                ? "Order Tracking"
                : response.type === "recommendation"
                    ? "Recommendation"
                    : response.type === "product_question"
                        ? "Product Q&A"
                        : response.type === "return"
                            ? "Return Request"
                            : "FAQ";

        events.unshift({
            customer: "Demo Shopper",
            category,
            status: response.type === "human_handoff" ? "Escalated" : "Resolved",
            escalated: response.type === "human_handoff" ? "Yes" : "No",
            message,
            timestamp: new Date().toISOString()
        });
        localStorage.setItem(CHAT_LOG_KEY, JSON.stringify(events.slice(0, 20)));
    }
    catch (error) {
        console.error("Unable to record demo chat event", error);
    }
}

function getCartTotal(items = []) {
    return items.reduce((total, item) => total + (item.price * item.quantity), 0);
}

function getCartQuantity(items = []) {
    return items.reduce((total, item) => total + item.quantity, 0);
}

function openCart() {
    if (cartPanel) {
        cartPanel.classList.add("open");
    }
}

function closeCart() {
    if (cartPanel) {
        cartPanel.classList.remove("open");
    }
}

function recordCartEvent(status, items, note = "") {
    const events = getCartEvents();
    const state = getCartState();

    const entry = {
        customer: "Demo Shopper",
        product: items.length ? items[0].name : "Cart",
        cartValue: getCartTotal(items),
        quantity: getCartQuantity(items),
        status,
        note,
        timestamp: new Date().toISOString()
    };

    events.unshift(entry);
    persistCartEvents(events);

    if (status === "Recovered") {
        state.status = "recovered";
        persistCartState(state);
    }
}

function renderCart() {
    const state = getCartState();
    const items = state.items || [];
    const quantity = getCartQuantity(items);
    const total = getCartTotal(items);

    if (cartCount) {
        cartCount.textContent = quantity;
    }

    if (cartItemCount) {
        cartItemCount.textContent = String(quantity);
    }

    if (cartSubtotal) {
        cartSubtotal.textContent = formatCurrency(total);
    }

    if (!cartItems) {
        return;
    }

    if (!items.length) {
        cartItems.innerHTML = `<div class="cart-empty"><p>Your cart is empty.</p></div>`;
        if (checkoutButton) {
            checkoutButton.disabled = true;
            checkoutButton.style.opacity = "0.55";
            checkoutButton.style.cursor = "not-allowed";
        }
        return;
    }

    if (checkoutButton) {
        checkoutButton.disabled = false;
        checkoutButton.style.opacity = "1";
        checkoutButton.style.cursor = "pointer";
    }

    cartItems.innerHTML = items.map(item => `
        <div class="cart-item" data-product-id="${item.id}">
            <div class="cart-item-header">
                <span class="cart-item-name">${item.name}</span>
                <span class="cart-item-price">${formatCurrency(item.price * item.quantity)}</span>
            </div>
            <div class="cart-item-controls">
                <div class="quantity-control">
                    <button type="button" data-action="decrease" data-product-id="${item.id}">−</button>
                    <span>${item.quantity}</span>
                    <button type="button" data-action="increase" data-product-id="${item.id}">+</button>
                </div>
                <button type="button" class="remove-item" data-action="remove" data-product-id="${item.id}">Remove</button>
            </div>
        </div>
    `).join("");

    cartItems.querySelectorAll("[data-action]").forEach(button => {
        button.addEventListener("click", () => {
            const productId = Number(button.dataset.productId);
            const action = button.dataset.action;
            const currentState = getCartState();
            const targetItem = currentState.items.find(item => item.id === productId);

            if (!targetItem) {
                return;
            }

            if (action === "increase") {
                targetItem.quantity += 1;
            }

            if (action === "decrease") {
                targetItem.quantity -= 1;
            }

            if (action === "remove") {
                currentState.items = currentState.items.filter(item => item.id !== productId);
            }

            if (targetItem && action === "decrease" && targetItem.quantity <= 0) {
                currentState.items = currentState.items.filter(item => item.id !== productId);
            }

            if (!currentState.items.length) {
                currentState.status = "active";
            }

            localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(currentState));
            scheduleCartAbandonment();
            renderCart();
        });
    });
}

function scheduleCartAbandonment() {
    const state = getCartState();

    if (window.__urbancartAbandonmentTimer) {
        clearTimeout(window.__urbancartAbandonmentTimer);
    }

    if (!state.items || !state.items.length) {
        return;
    }

    if (state.status === "abandoned" || state.status === "recovered" || state.status === "checked_out") {
        return;
    }

    window.__urbancartAbandonmentTimer = setTimeout(() => {
        const latest = getCartState();

        if (!latest.items || !latest.items.length) {
            return;
        }

        if (latest.status === "abandoned" || latest.status === "recovered" || latest.status === "checked_out") {
            return;
        }

        latest.status = "abandoned";
        latest.abandonedAt = new Date().toISOString();
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(latest));
        recordCartEvent("Abandoned", latest.items, "Cart left idle after demo timeout");
        showRecoveryBanner();
    }, ABANDONMENT_TIMEOUT);
}

function showRecoveryBanner() {
    if (recoveryBanner) {
        recoveryBanner.classList.remove("hidden");
    }
}

function hideRecoveryBanner() {
    if (recoveryBanner) {
        recoveryBanner.classList.add("hidden");
    }
}

function addToCart(productId) {
    const product = PRODUCT_CATALOG.find(item => item.id === productId);
    if (!product) {
        return;
    }

    const state = getCartState();
    const match = state.items.find(item => item.id === product.id);

    if (match) {
        match.quantity += 1;
    }
    else {
        state.items.push({
            id: product.id,
            name: product.name,
            price: product.price,
            quantity: 1
        });
    }

    state.status = "active";
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
    openCart();
    scheduleCartAbandonment();
    renderCart();
}

function renderCatalog() {
    if (!catalogGrid) {
        return;
    }

    catalogGrid.innerHTML = PRODUCT_CATALOG.map(product => `
        <article class="catalog-card">
            <div>
                <p class="catalog-category">${product.category} · ${product.brand}</p>
                <h4>${product.name}</h4>
                <p class="catalog-description">${product.description}</p>
            </div>
            <div class="catalog-card-footer">
                <strong>${formatCurrency(product.price)}</strong>
                <button type="button" data-catalog-product="${product.id}">Add to cart</button>
            </div>
        </article>
    `).join("");

    catalogGrid.querySelectorAll("[data-catalog-product]").forEach(button => {
        button.addEventListener("click", () => {
            addToCart(Number(button.dataset.catalogProduct));
            addMessage(`Added ${PRODUCT_CATALOG.find(product => product.id === Number(button.dataset.catalogProduct)).name} to your cart.`, "bot");
        });
    });
}

function parseProductSuggestions(replyText) {
    if (!replyText) {
        return [];
    }

    const lowerReply = replyText.toLowerCase();

    return PRODUCT_CATALOG.filter(product => lowerReply.includes(product.name.toLowerCase()));
}

function renderProductSuggestions(replyText, products = []) {
    const suggestions = products.length ? products.slice(0, 3) : parseProductSuggestions(replyText);

    if (!suggestions.length || !chatBody) {
        return;
    }

    const existing = document.getElementById("productSuggestions");
    if (existing) {
        existing.remove();
    }

    const wrapper = document.createElement("div");
    wrapper.id = "productSuggestions";
    wrapper.classList.add("product-suggestions");

    suggestions.forEach(product => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.classList.add("product-suggestion-btn");
        btn.innerHTML = `<span>${product.name}</span><small>${formatCurrency(product.price)} · ${product.description || "Available now"}</small>`;
        btn.addEventListener("click", () => {
            addToCart(product.id);
            const notice = `Demo cart updated with ${product.name}.`;
            addMessage(notice, "bot");
        });
        wrapper.appendChild(btn);
    });

    chatBody.appendChild(wrapper);
}

function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    if (themeToggle) {
        themeToggle.innerText = theme === "dark" ? "☀️" : "🌙";
    }
    localStorage.setItem("urbancart-theme", theme);
}

(function initTheme() {
    const saved = localStorage.getItem("urbancart-theme");
    const prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(saved || (prefersDark ? "dark" : "light"));
})();

if (themeToggle) {
    themeToggle.addEventListener("click", () => {
        const current = document.documentElement.getAttribute("data-theme");
        applyTheme(current === "dark" ? "light" : "dark");
    });
}

const SESSION_ID = crypto.randomUUID();

const quickMessages = {
    "Recommend Products": "I want a product recommendation.",
    "Track Order": "I want to track my order.",
    "Return Item": "I want to return my order.",
    "FAQs": "What services do you provide?",
    "Contact Support": "I want to speak with a human support representative."
};

function addMessage(message, sender) {
    const messageDiv = document.createElement("div");
    messageDiv.classList.add(sender);
    messageDiv.innerHTML = `<p>${message}</p>`;
    chatBody.appendChild(messageDiv);
    chatBody.scrollTop = chatBody.scrollHeight;
}

function appendQuickMenu() {
    const existing = document.getElementById("dynamicQuickActions");
    if (existing) {
        existing.remove();
    }

    const menu = document.createElement("div");
    menu.classList.add("quick-actions");
    menu.id = "dynamicQuickActions";

    Object.keys(quickMessages).forEach(label => {
        const button = document.createElement("button");
        button.classList.add("quick-btn");
        button.innerText = label;
        button.addEventListener("click", () => {
            sendMessage(quickMessages[label]);
        });
        menu.appendChild(button);
    });

    chatBody.appendChild(menu);
    chatBody.scrollTop = chatBody.scrollHeight;
}

function showTyping() {
    const typing = document.createElement("div");
    typing.classList.add("bot");
    typing.id = "typing";
    typing.innerHTML = `
        <div class="typing-indicator">
            <span></span>
            <span></span>
            <span></span>
        </div>
    `;
    chatBody.appendChild(typing);
    chatBody.scrollTop = chatBody.scrollHeight;
}

function removeTyping() {
    const typing = document.getElementById("typing");
    if (typing) {
        typing.remove();
    }
}

async function sendMessage(message) {
    if (!message.trim()) return;

    const existingMenu = document.getElementById("dynamicQuickActions");
    if (existingMenu) {
        existingMenu.remove();
    }

    addMessage(message, "user");
    messageInput.value = "";
    showTyping();

    try {
        const response = await fetch(API_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: message,
                session_id: SESSION_ID
            })
        });

        const data = await response.json();
        removeTyping();
        addMessage(data.reply, "bot");
        recordChatEvent(message, data);
        renderProductSuggestions(data.reply, data.data && data.data.products ? data.data.products : []);
        appendQuickMenu();
    }
    catch (error) {
        removeTyping();
        addMessage("Unable to connect to UrbanCart server. Please try again.", "bot");
        console.error(error);
    }
}

if (sendBtn) {
    sendBtn.addEventListener("click", () => {
        sendMessage(messageInput.value);
    });
}

if (messageInput) {
    messageInput.addEventListener("keydown", function (event) {
        if (event.key === "Enter") {
            event.preventDefault();
            sendMessage(messageInput.value);
        }
    });
}

document.querySelectorAll(".quick-btn").forEach(button => {
    button.addEventListener("click", () => {
        const text = button.innerText;
        sendMessage(quickMessages[text]);
    });
});

if (cartButton) {
    cartButton.addEventListener("click", () => {
        const state = getCartState();
        if (state.items && state.items.length) {
            openCart();
        }
        else {
            openCart();
        }
    });
}

if (closeCartButton) {
    closeCartButton.addEventListener("click", closeCart);
}

if (continueShoppingButton) {
    continueShoppingButton.addEventListener("click", () => {
        closeCart();
    });
}

if (returnToCartButton) {
    returnToCartButton.addEventListener("click", () => {
        const state = getCartState();
        state.status = "recovered";
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(state));
        recordCartEvent("Recovered", state.items, "Customer returned to cart after abandonment alert");
        hideRecoveryBanner();
        openCart();
    });
}

if (dismissRecoveryButton) {
    dismissRecoveryButton.addEventListener("click", () => {
        hideRecoveryBanner();
    });
}

if (checkoutButton) {
    checkoutButton.addEventListener("click", () => {
        const state = getCartState();
        if (!state.items || !state.items.length) {
            return;
        }

        state.status = "checked_out";
        recordCartEvent("Checked Out", state.items, "Demo checkout simulation");
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify({ items: [], status: "checked_out" }));
        hideRecoveryBanner();
        closeCart();
        renderCart();
        addMessage("Demo checkout complete. This cart has been marked as checked out in the analytics view.", "bot");
    });
}

window.onload = () => {
    if (messageInput) {
        messageInput.focus();
    }
    renderCart();
    renderCatalog();
    scheduleCartAbandonment();
};