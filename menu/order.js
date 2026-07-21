(() => {
  const storageKey = "heixiang-menu-local-order-v1";
  const hero = document.querySelector(".hero");
  const nav = document.querySelector(".category-nav");
  const menu = document.querySelector(".menu");
  const categories = Array.from(document.querySelectorAll(".category"));
  const footer = document.querySelector("footer");

  if (!nav || !menu || categories.length === 0) return;

  const cart = readCart();
  const itemsById = new Map();
  const productsById = new Map();
  let activeCategory = null;
  let cartOpen = false;
  let openProductId = null;

  makeCompactHeader();

  const categoryData = categories.map((section, index) => ({
    index,
    label: section.querySelector("h2")?.textContent?.trim() || `系列 ${index + 1}`,
    count: section.querySelector(".category-heading span")?.textContent?.replace(/\s/g, "") || "",
    section,
    products: prepareCategory(section, index),
  }));

  nav.className = "order-home";
  nav.setAttribute("aria-label", "选择点单系列");
  nav.innerHTML = `
    <div class="category-grid" role="list"></div>
    <div class="selection-toolbar" hidden></div>
  `;

  const grid = nav.querySelector(".category-grid");
  const toolbar = nav.querySelector(".selection-toolbar");
  grid.append(
    makeCategoryButton({ label: "全部商品", count: "146 项", index: "all", tone: "all" }),
    ...categoryData.map((category) => makeCategoryButton(category)),
  );

  const cartBar = document.createElement("aside");
  cartBar.className = "order-cart";
  cartBar.setAttribute("aria-live", "polite");
  cartBar.innerHTML = `
    <button class="cart-summary" type="button" aria-expanded="false">
      <span class="cart-label">本地点单</span>
      <strong class="cart-total">未选商品</strong>
      <span class="cart-action">查看订单</span>
    </button>
    <section class="cart-panel" hidden aria-label="当前订单"></section>
  `;
  footer?.before(cartBar);

  const specSheet = document.createElement("section");
  specSheet.className = "spec-sheet";
  specSheet.hidden = true;
  specSheet.innerHTML = `
    <button class="spec-sheet-backdrop" type="button" aria-label="关闭规格选择" data-close-spec></button>
    <div class="spec-dialog" role="dialog" aria-modal="true" aria-labelledby="spec-title">
      <div class="spec-dialog-head">
        <div><p>选择规格</p><h2 id="spec-title"></h2></div>
        <button type="button" class="spec-close" aria-label="关闭规格选择" data-close-spec>×</button>
      </div>
      <div class="spec-options"></div>
    </div>
  `;
  footer?.before(specSheet);

  const cartSummary = cartBar.querySelector(".cart-summary");
  const cartPanel = cartBar.querySelector(".cart-panel");

  cartSummary.addEventListener("click", () => {
    cartOpen = !cartOpen;
    renderCart();
  });

  grid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (button) setCategory(button.dataset.category);
  });

  toolbar.addEventListener("click", (event) => {
    if (event.target.closest("button[data-change-category]")) setCategory(null);
  });

  menu.addEventListener("click", (event) => {
    const productButton = event.target.closest("button[data-product-id]");
    if (productButton) {
      openSpecPicker(productButton.dataset.productId);
      return;
    }
    const quantityButton = event.target.closest("button[data-item-id]");
    if (quantityButton) updateQuantity(quantityButton.dataset.itemId, Number(quantityButton.dataset.change));
  });

  cartPanel.addEventListener("click", (event) => {
    const quantityButton = event.target.closest("button[data-item-id]");
    if (quantityButton) updateQuantity(quantityButton.dataset.itemId, Number(quantityButton.dataset.change));
  });

  specSheet.addEventListener("click", (event) => {
    if (event.target.closest("[data-close-spec]")) {
      closeSpecPicker();
      return;
    }
    const variantButton = event.target.closest("button[data-variant-id]");
    if (variantButton) {
      updateQuantity(variantButton.dataset.variantId, 1);
      closeSpecPicker();
    }
  });

  setCategory(null);
  renderCart();

  function makeCompactHeader() {
    if (!hero) return;
    hero.classList.add("order-header");
    hero.innerHTML = `<div class="hero-inner"><h1>黑象小酒馆 · 点单</h1></div>`;
  }

  function makeCategoryButton({ label, count, index, tone = "" }) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `category-card ${tone}`.trim();
    button.dataset.category = index;
    button.setAttribute("role", "listitem");
    button.innerHTML = `<span>${escapeHtml(label)}</span><small>${escapeHtml(count)}</small>`;
    return button;
  }

  function prepareCategory(section, categoryIndex) {
    const rows = Array.from(section.querySelectorAll("tbody tr"));
    const groups = new Map();

    rows.forEach((row, rowIndex) => {
      const cells = row.querySelectorAll("td");
      const item = {
        id: `${categoryIndex}-${rowIndex}`,
        category: section.querySelector("h2")?.textContent?.trim() || "未分类",
        name: cells[0]?.textContent?.trim() || "未命名商品",
        spec: cells[1]?.textContent?.trim() || "标准",
        unit: cells[2]?.textContent?.trim() || "份",
        price: Number((cells[3]?.textContent || "").replace(/[^\d.]/g, "")) || 0,
      };
      itemsById.set(item.id, item);
      const group = groups.get(item.name) || [];
      group.push(item);
      groups.set(item.name, group);
    });

    const products = Array.from(groups.values()).map((variants, productIndex) => {
      const product = {
        id: `product-${categoryIndex}-${productIndex}`,
        name: variants[0].name,
        variants,
      };
      productsById.set(product.id, product);
      return product;
    });

    const headRow = section.querySelector("thead tr");
    if (headRow) {
      headRow.innerHTML = "<th scope=\"col\">商品</th><th scope=\"col\">规格与单位</th><th scope=\"col\">价格</th><th scope=\"col\" class=\"order-col-head\">点单</th>";
    }

    const body = section.querySelector("tbody");
    if (body) body.innerHTML = products.map(renderProductRow).join("");
    return products;
  }

  function renderProductRow(product) {
    if (product.variants.length === 1) {
      const item = product.variants[0];
      return `
        <tr data-item-id="${item.id}">
          <td>${productLabel(item.name, product.variants)}</td>
          <td>${formatSpecAndUnit(item)}</td>
          <td class="price">${formatPrice(item.price)}</td>
          <td class="order-control-cell">${quantityControl(item.id, cart[item.id]?.quantity || 0)}</td>
        </tr>
      `;
    }

    return `
      <tr class="has-specs" data-product-row="${product.id}">
        <td>${productLabel(product.name, product.variants)}</td>
        <td>${variantSpecList(product.variants)}</td>
        <td class="price">${variantPriceList(product.variants)}</td>
        <td class="order-control-cell">${specPickerControl(product)}</td>
      </tr>
    `;
  }

  function formatSpecAndUnit(item) {
    return specLabel(item);
  }

  function specLabel(item) {
    const spec = escapeHtml(item.spec);
    const unit = escapeHtml(item.unit);
    return unit && unit !== item.spec ? `${spec} · ${unit}` : spec;
  }

  function productLabel(name, variants) {
    return `
      <div class="product-title">${escapeHtml(name)}</div>
      <div class="product-summary">
        ${variants.map((item) => `<span><small>${specLabel(item)}</small><b>${formatPrice(item.price)}</b></span>`).join("")}
      </div>
    `;
  }

  function variantSpecList(variants) {
    return `<div class="variant-spec-list">${variants.map((item) => `
      <span><strong>${escapeHtml(item.spec)}</strong>${item.unit && item.unit !== item.spec ? `<small>${escapeHtml(item.unit)}</small>` : ""}</span>
    `).join("")}</div>`;
  }

  function variantPriceList(variants) {
    return `<div class="variant-price-list">${variants.map((item) => `<strong>${formatPrice(item.price)}</strong>`).join("")}</div>`;
  }

  function specPickerControl(product) {
    const selected = product.variants.reduce((total, item) => total + (cart[item.id]?.quantity || 0), 0);
    return `
      <button type="button" class="spec-picker-trigger" data-product-id="${product.id}">
        <span class="product-picked">${selected ? `已选 ${selected} 件` : "选规格"}</span>
        <small>${product.variants.map((item) => escapeHtml(item.spec)).join(" · ")}</small>
      </button>
    `;
  }

  function setCategory(next) {
    activeCategory = next;
    const showAll = next === "all";
    categoryData.forEach((category) => {
      category.section.hidden = next === null || !(showAll || String(category.index) === next);
    });

    if (next === null) {
      nav.classList.remove("is-compact");
      grid.hidden = false;
      toolbar.hidden = true;
      return;
    }

    const selectedName = showAll
      ? "全部商品"
      : categoryData.find((category) => String(category.index) === next)?.label || "系列";
    nav.classList.add("is-compact");
    grid.hidden = true;
    toolbar.hidden = false;
    toolbar.innerHTML = `<strong>${escapeHtml(selectedName)}</strong><button type="button" data-change-category>返回分类</button>`;
    menu.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openSpecPicker(productId) {
    const product = productsById.get(productId);
    if (!product) return;
    openProductId = productId;
    specSheet.querySelector("#spec-title").textContent = product.name;
    specSheet.querySelector(".spec-options").innerHTML = product.variants.map((item) => {
      const selected = cart[item.id]?.quantity || 0;
      return `
        <button type="button" class="spec-option" data-variant-id="${item.id}">
          <span><strong>${escapeHtml(item.spec)}</strong><small>${escapeHtml(item.unit)}</small></span>
          <span><b>${formatPrice(item.price)}</b>${selected ? `<em>已选 ${selected} 件</em>` : ""}</span>
        </button>
      `;
    }).join("");
    specSheet.hidden = false;
    document.body.classList.add("spec-sheet-open");
    specSheet.querySelector(".spec-option")?.focus();
  }

  function closeSpecPicker() {
    openProductId = null;
    specSheet.hidden = true;
    document.body.classList.remove("spec-sheet-open");
  }

  function updateQuantity(itemId, change) {
    const item = itemsById.get(itemId) || cart[itemId];
    if (!item) return;
    const nextQuantity = Math.max(0, (cart[itemId]?.quantity || 0) + change);
    if (nextQuantity === 0) delete cart[itemId];
    else cart[itemId] = { ...item, quantity: nextQuantity };
    saveCart();

    document.querySelectorAll(`[data-item-id="${CSS.escape(itemId)}"]`).forEach((node) => {
      const control = node.closest(".order-control-cell");
      if (control) control.innerHTML = quantityControl(itemId, nextQuantity);
    });
    refreshProductControls();
    renderCart();
  }

  function refreshProductControls() {
    productsById.forEach((product) => {
      if (product.variants.length < 2) return;
      const selected = product.variants.reduce((total, item) => total + (cart[item.id]?.quantity || 0), 0);
      document.querySelectorAll(`button[data-product-id="${CSS.escape(product.id)}"] .product-picked`).forEach((label) => {
        label.textContent = selected ? `已选 ${selected} 件` : "选规格";
      });
    });
  }

  function renderCart() {
    const lines = Object.values(cart).filter((item) => item.quantity > 0);
    const quantity = lines.reduce((total, item) => total + item.quantity, 0);
    const total = lines.reduce((sum, item) => sum + item.price * item.quantity, 0);
    cartSummary.querySelector(".cart-total").textContent = quantity ? `${quantity} 件 · ${formatPrice(total)}` : "未选商品";
    cartSummary.querySelector(".cart-action").textContent = cartOpen ? "收起订单" : "查看订单";
    cartSummary.setAttribute("aria-expanded", String(cartOpen));
    cartPanel.hidden = !cartOpen;

    if (!cartOpen) return;
    cartPanel.innerHTML = lines.length
      ? `
        <div class="cart-panel-head"><strong>当前订单</strong><span>${quantity} 件</span></div>
        <ul class="cart-lines">
          ${lines.map((item) => `
            <li>
              <div><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.spec)} · ${escapeHtml(item.unit)} · ${formatPrice(item.price)}</small></div>
              <div class="cart-line-actions">
                ${quantityControl(item.id, item.quantity)}
                <b>${formatPrice(item.price * item.quantity)}</b>
              </div>
            </li>
          `).join("")}
        </ul>
        <div class="cart-grand-total"><span>合计</span><strong>${formatPrice(total)}</strong></div>
      `
      : `<div class="cart-empty">还没有加入商品。选择一个分类后，开始点单。</div>`;
  }

  function quantityControl(itemId, quantity) {
    return `
      <div class="quantity-control" aria-label="调整数量">
        <button type="button" data-item-id="${itemId}" data-change="-1" aria-label="减少数量">−</button>
        <output aria-label="当前数量">${quantity}</output>
        <button type="button" data-item-id="${itemId}" data-change="1" aria-label="增加数量">+</button>
      </div>
    `;
  }

  function readCart() {
    try {
      return JSON.parse(localStorage.getItem(storageKey) || "{}");
    } catch {
      return {};
    }
  }

  function saveCart() {
    localStorage.setItem(storageKey, JSON.stringify(cart));
  }

  function formatPrice(value) {
    return `¥${Number(value).toFixed(Number.isInteger(value) ? 0 : 1)}`;
  }

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
