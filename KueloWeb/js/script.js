document.addEventListener("DOMContentLoaded", () => {
    const WHATSAPP_NUMBER = "6282386757767";
    // Tempel URL Web App Google Apps Script pada bagian ini setelah deployment.
    const GOOGLE_SHEETS_WEB_APP_URL = "https://script.google.com/macros/s/AKfycbxJBXDP58ll9i0yfGaGRwtQ_Yku0V-PqQ2nl5-KJvpcKIvOYyF3Y2EG8pf35XOHWXo/exec";
    const MINIMUM_PER_PRODUCT = 50;

    // Navigasi mobile dan tahun footer.
    const menuButton = document.querySelector(".menu-toggle");
    const navigation = document.querySelector(".nav-links");

    if (menuButton && navigation) {
        menuButton.addEventListener("click", () => {
            const isOpen = navigation.classList.toggle("show");
            menuButton.setAttribute("aria-expanded", String(isOpen));
            menuButton.setAttribute("aria-label", isOpen ? "Tutup menu" : "Buka menu");
        });

        navigation.querySelectorAll("a").forEach((link) => {
            link.addEventListener("click", () => {
                navigation.classList.remove("show");
                menuButton.setAttribute("aria-expanded", "false");
            });
        });
    }

    document.querySelectorAll(".year").forEach((element) => {
        element.textContent = new Date().getFullYear();
    });

    // Pencarian dan filter katalog.
    const searchInput = document.querySelector("#productSearch");
    const filterButtons = document.querySelectorAll(".filter-button");
    const productCards = document.querySelectorAll(".catalog-card");
    const emptyMessage = document.querySelector("#emptyMessage");
    let selectedCategory = "semua";

    function filterProducts() {
        let visibleProducts = 0;
        const keyword = searchInput ? searchInput.value.toLowerCase().trim() : "";

        productCards.forEach((card) => {
            const matchesName = (card.dataset.name || "").includes(keyword);
            const category = (card.dataset.category || "").toLowerCase();
            const matchesCategory = selectedCategory === "semua" || category === selectedCategory;
            const visible = matchesName && matchesCategory;
            card.hidden = !visible;
            if (visible) visibleProducts += 1;
        });

        if (emptyMessage) emptyMessage.hidden = visibleProducts > 0;
    }

    searchInput?.addEventListener("input", filterProducts);
    filterButtons.forEach((button) => {
        button.addEventListener("click", () => {
            filterButtons.forEach((item) => item.classList.remove("active"));
            button.classList.add("active");
            selectedCategory = (button.dataset.filter || "semua").toLowerCase();
            filterProducts();
        });
    });

    // Data produk dibaca langsung dari kartu katalog agar harga dan nama tetap satu sumber.
    const products = new Map();
    productCards.forEach((card) => {
        const name = card.dataset.name || "";
        const title = card.querySelector("h3")?.textContent.trim() || name;
        const image = card.querySelector(".product-image-wrap img")?.getAttribute("src") || "";
        const priceText = card.dataset.price || "";
        const price = Number(priceText.replace(/[^0-9]/g, ""));
        products.set(name.toLowerCase(), { name: title, key: name.toLowerCase(), image, price });
    });

    // Keranjang disimpan di browser agar tidak hilang saat halaman dimuat ulang.
    const CART_STORAGE_KEY = "kuelo_cart_v1";
    let cart = loadCart();

    function loadCart() {
        try {
            const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "{}");
            return saved && typeof saved === "object" ? saved : {};
        } catch {
            return {};
        }
    }

    function saveCart() {
        localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    }

    function cartEntries() {
        return Object.values(cart).filter((item) => item.quantity > 0);
    }

    function formatRupiah(value) {
        return new Intl.NumberFormat("id-ID", {
            style: "currency",
            currency: "IDR",
            maximumFractionDigits: 0
        }).format(value).replace(/\s/g, "");
    }

    function cartTotal() {
        return cartEntries().reduce((total, item) => total + item.price * item.quantity, 0);
    }

    // Badge keranjang menghitung jumlah jenis produk unik, bukan total pcs.
    // Contoh: 50 pcs Risoles tetap dihitung 1 produk di ikon keranjang.
    function cartQuantity() {
        return cartEntries().length;
    }

    function renderCart() {
        const cartItems = document.querySelector("#cartItems");
        const cartCount = document.querySelector("#cartCount");
        const cartTotalElement = document.querySelector("#cartTotal");
        const cartEmpty = document.querySelector("#cartEmpty");
        const checkoutButton = document.querySelector("#continueCheckoutButton");
        const entries = cartEntries();
        if (cartCount) cartCount.textContent = String(cartQuantity());
        if (!cartItems) return;
        cartItems.innerHTML = "";
        if (cartEmpty) cartEmpty.hidden = entries.length > 0;
        if (checkoutButton) checkoutButton.disabled = entries.length === 0;
        if (cartTotalElement) cartTotalElement.textContent = formatRupiah(cartTotal());

        entries.forEach((item) => {
            const row = document.createElement("article");
            row.className = "cart-item";

            const image = document.createElement("img");
            image.src = item.image;
            image.alt = item.name;

            const details = document.createElement("div");
            details.className = "cart-item-details";

            const name = document.createElement("h3");
            name.textContent = item.name;
            const price = document.createElement("p");
            price.textContent = `${formatRupiah(item.price)} / pcs`;
            const subtotal = document.createElement("strong");
            subtotal.textContent = formatRupiah(item.price * item.quantity);

            const controls = document.createElement("div");
            controls.className = "quantity-controls";
            const decrease = createQuantityButton("−", "Kurangi jumlah", () => updateQuantity(item.key, item.quantity - 1));
            const quantity = document.createElement("span");
            quantity.textContent = String(item.quantity);
            const increase = createQuantityButton("+", "Tambah jumlah", () => updateQuantity(item.key, item.quantity + 1));
            const remove = document.createElement("button");
            remove.type = "button";
            remove.className = "cart-remove";
            remove.textContent = "Hapus";
            remove.addEventListener("click", () => removeFromCart(item.key));
            controls.append(decrease, quantity, increase, remove);

            details.append(name, price, subtotal, controls);
            row.append(image, details);
            cartItems.append(row);
        });
    }

    function createQuantityButton(label, ariaLabel, onClick) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "quantity-button";
        button.textContent = label;
        button.setAttribute("aria-label", ariaLabel);
        button.addEventListener("click", onClick);
        return button;
    }

    function addToCart(productName) {
        const key = productName.toLowerCase();
        const product = products.get(key);
        if (!product) return;

        if (!cart[key]) {
            cart[key] = { ...product, quantity: MINIMUM_PER_PRODUCT };
        } else {
            cart[key].quantity += MINIMUM_PER_PRODUCT;
        }

        saveCart();
        renderCart();
        showNotice(`${product.name} ditambahkan ke keranjang (${MINIMUM_PER_PRODUCT} pcs).`);
    }

    function updateQuantity(key, quantity) {
        if (!cart[key]) return;
        if (quantity < MINIMUM_PER_PRODUCT) {
            showNotice(`Minimal ${MINIMUM_PER_PRODUCT} pcs untuk setiap produk.`);
            return;
        }
        cart[key].quantity = quantity;
        saveCart();
        renderCart();
    }

    function removeFromCart(key) {
        delete cart[key];
        saveCart();
        renderCart();
    }

    function showNotice(message) {
        let notice = document.querySelector("#cartNotice");
        if (!notice) {
            notice = document.createElement("div");
            notice.id = "cartNotice";
            notice.className = "cart-notice";
            notice.setAttribute("role", "status");
            document.body.append(notice);
        }
        notice.textContent = message;
        notice.classList.add("show");
        window.clearTimeout(showNotice.timer);
        showNotice.timer = window.setTimeout(() => notice.classList.remove("show"), 2600);
    }

    // Tombol tambah pada setiap kartu katalog.
    document.querySelectorAll(".add-cart-button").forEach((button) => {
        button.addEventListener("click", () => addToCart(button.dataset.addProduct || ""));
    });

    // Detail produk.
    const productModal = document.querySelector("#productModal");
    const modalImage = document.querySelector("#modalImage");
    const modalTitle = document.querySelector("#modalTitle");
    const modalDescription = document.querySelector("#modalDescription");
    const modalPrice = document.querySelector("#modalPrice");
    let activeDetailProduct = "";

    function openProductDetail(card) {
        if (!productModal) return;
        const image = card.querySelector(".product-image-wrap img");
        const title = card.querySelector("h3");
        activeDetailProduct = card.dataset.name || "";
        if (image && modalImage) {
            modalImage.src = image.getAttribute("src");
            modalImage.alt = image.alt;
        }
        if (title && modalTitle) modalTitle.textContent = title.textContent.trim();
        if (modalDescription) modalDescription.textContent = card.dataset.description || "";
        if (modalPrice) modalPrice.textContent = card.dataset.price || "";
        productModal.showModal();
        document.body.classList.add("modal-open");
    }

    document.querySelectorAll(".detail-button").forEach((button) => {
        button.addEventListener("click", () => {
            const card = button.closest(".catalog-card");
            if (card) openProductDetail(card);
        });
    });

    document.querySelector("#modalAddCart")?.addEventListener("click", () => {
        addToCart(activeDetailProduct);
        productModal?.close();
        document.body.classList.remove("modal-open");
    });

    document.querySelector(".modal-close")?.addEventListener("click", () => productModal?.close());
    productModal?.addEventListener("click", (event) => {
        if (event.target === productModal) productModal.close();
    });
    productModal?.addEventListener("close", () => document.body.classList.remove("modal-open"));

    // Dialog keranjang dan checkout.
    const cartModal = document.querySelector("#cartModal");
    const checkoutModal = document.querySelector("#checkoutModal");
    const checkoutSummary = document.querySelector("#checkoutSummary");
    const checkoutForm = document.querySelector("#checkoutForm");
    const checkoutStatus = document.querySelector("#checkoutStatus");
    const submitOrderButton = document.querySelector("#submitOrderButton");

    document.querySelector("#openCartButton")?.addEventListener("click", () => {
        if (!cartModal) {
            window.location.href = "katalog.html#keranjang";
            return;
        }
        renderCart();
        cartModal.showModal();
    });

    // Jika pengguna datang dari halaman lain melalui ikon keranjang, buka dialog otomatis.
    if (window.location.hash === "#keranjang" && cartModal) {
        renderCart();
        cartModal.showModal();
    }
    document.querySelector("#closeCartButton")?.addEventListener("click", () => cartModal?.close());
    cartModal?.addEventListener("click", (event) => {
        if (event.target === cartModal) cartModal.close();
    });

    document.querySelector("#continueCheckoutButton")?.addEventListener("click", () => {
        const invalidItem = cartEntries().find((item) => item.quantity < MINIMUM_PER_PRODUCT);
        if (invalidItem) {
            showNotice(`${invalidItem.name} minimal ${MINIMUM_PER_PRODUCT} pcs.`);
            return;
        }
        checkoutSummary.innerHTML = "";
        cartEntries().forEach((item) => {
            const line = document.createElement("p");
            line.textContent = `${item.name} — ${item.quantity} pcs — ${formatRupiah(item.price * item.quantity)}`;
            checkoutSummary.append(line);
        });
        const total = document.createElement("strong");
        total.textContent = `Total: ${formatRupiah(cartTotal())}`;
        checkoutSummary.append(total);
        checkoutStatus.textContent = "";
        cartModal?.close();
        checkoutModal?.showModal();
    });

    document.querySelector("#closeCheckoutButton")?.addEventListener("click", () => checkoutModal?.close());
    checkoutModal?.addEventListener("click", (event) => {
        if (event.target === checkoutModal) checkoutModal.close();
    });

    function buildWhatsAppMessage(order) {
        const lines = [
            "Halo KUELO, saya ingin melakukan pemesanan.",
            "",
            "*DETAIL PESANAN*",
            ...order.items.map((item) => `- ${item.name}: ${item.quantity} pcs x ${formatRupiah(item.price)} = ${formatRupiah(item.subtotal)}`),
            "",
            `*Total: ${formatRupiah(order.total)}*`,
            "",
            `Nama: ${order.customer.name}`,
            `Nomor WhatsApp: ${order.customer.phone}`,
            `Alamat / Pengambilan: ${order.customer.address}`,
            `Catatan: ${order.customer.notes || "-"}`,
            "",
            `ID Pesanan: ${order.orderId}`,
            "Mohon konfirmasi pesanan dan informasi pembayaran. Terima kasih."
        ];
        return lines.join("\n");
    }

    async function saveOrderToSpreadsheet(order) {
        if (!GOOGLE_SHEETS_WEB_APP_URL.startsWith("https://script.google.com/macros/s/")) {
            return { saved: false, message: "Google Sheets belum dihubungkan. Tambahkan URL Web App pada js/script.js." };
        }

        const payload = new URLSearchParams({ payload: JSON.stringify(order) });
        try {
            // no-cors digunakan agar request sederhana tidak terhalang preflight browser.
            await fetch(GOOGLE_SHEETS_WEB_APP_URL, {
                method: "POST",
                mode: "no-cors",
                body: payload
            });
            return { saved: true, message: "Permintaan pencatatan telah dikirim ke Google Sheets." };
        } catch (error) {
            console.error("Gagal mengirim data ke Google Sheets:", error);
            return { saved: false, message: "Data spreadsheet gagal dikirim. Pesanan tetap bisa diteruskan melalui WhatsApp." };
        }
    }

    checkoutForm?.addEventListener("submit", async (event) => {
        event.preventDefault();
        const entries = cartEntries();
        if (!entries.length) {
            checkoutStatus.textContent = "Keranjang masih kosong.";
            return;
        }
        const invalidItem = entries.find((item) => item.quantity < MINIMUM_PER_PRODUCT);
        if (invalidItem) {
            checkoutStatus.textContent = `${invalidItem.name} minimal ${MINIMUM_PER_PRODUCT} pcs.`;
            return;
        }

        const formData = new FormData(checkoutForm);
        const now = new Date();
        const orderId = `KUELO-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const order = {
            orderId,
            createdAt: now.toISOString(),
            items: entries.map((item) => ({
                name: item.name,
                quantity: item.quantity,
                price: item.price,
                subtotal: item.price * item.quantity
            })),
            total: cartTotal(),
            customer: {
                name: String(formData.get("customerName") || "").trim(),
                phone: String(formData.get("customerPhone") || "").trim(),
                address: String(formData.get("customerAddress") || "").trim(),
                notes: String(formData.get("orderNotes") || "").trim()
            }
        };

        if (!order.customer.name || !order.customer.phone || !order.customer.address) {
            checkoutStatus.textContent = "Mohon lengkapi nama, nomor WhatsApp, dan alamat.";
            return;
        }

        submitOrderButton.disabled = true;
        submitOrderButton.textContent = "Menyimpan pesanan...";
        const saveResult = await saveOrderToSpreadsheet(order);
        const whatsappText = encodeURIComponent(buildWhatsAppMessage(order));
        const whatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${whatsappText}`;

        if (!saveResult.saved) {
            checkoutStatus.textContent = saveResult.message;
        } else {
            checkoutStatus.textContent = "Data pesanan dikirim. WhatsApp akan dibuka untuk konfirmasi.";
        }

        // Beri waktu singkat agar status terlihat sebelum berpindah ke WhatsApp.
        window.setTimeout(() => {
            window.location.href = whatsappUrl;
            submitOrderButton.disabled = false;
            submitOrderButton.textContent = "Simpan Pesanan & Lanjut ke WhatsApp";
            cart = {};
            saveCart();
            renderCart();
            checkoutForm.reset();
        }, 700);
    });

    renderCart();
});
