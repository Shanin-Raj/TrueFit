// Main controller for TRUE FIT Interactive Landing Page

document.addEventListener("DOMContentLoaded", () => {
  // --- DOM Elements ---
  const preloader = document.getElementById("preloader");
  const preloaderStatus = document.getElementById("preloader-status");
  const preloaderBar = document.getElementById("preloader-bar");
  const navbar = document.getElementById("main-navbar");
  const mobileNav = document.getElementById("mobile-nav");
  const btnMenuToggle = document.getElementById("btn-menu-toggle");
  
  const heroTrack = document.getElementById("hero-track");
  const canvas = document.getElementById("hero-canvas");
  const ctx = canvas.getContext("2d");
  
  const slide1 = document.getElementById("slide-1");
  const slide2 = document.getElementById("slide-2");
  const slide3 = document.getElementById("slide-3");

  // --- Animation State ---
  const totalFrames = 40;
  const images = [];
  let loadedImagesCount = 0;
  let currentFrame = 0; // Current rendered frame (interpolated)
  let targetFrame = 0;  // Target frame based on scroll/swipe position
  let isLoaded = false;

  // --- Image Preloading ---
  function preloadImages() {
    for (let i = 1; i <= totalFrames; i++) {
      const img = new Image();
      // Format number to 3 digits (001, 002, ..., 040)
      const frameNum = String(i).padStart(3, "0");
      img.src = `frames/ezgif-frame-${frameNum}.jpg`;
      
      img.onload = () => {
        loadedImagesCount++;
        updatePreloader();
        if (loadedImagesCount === totalFrames) {
          onPreloadingComplete();
        }
      };
      
      img.onerror = () => {
        // Fallback or increment if a frame fails to load to prevent blocking
        console.error(`Error loading frame ezgif-frame-${frameNum}.jpg`);
        loadedImagesCount++;
        updatePreloader();
        if (loadedImagesCount === totalFrames) {
          onPreloadingComplete();
        }
      };
      
      images.push(img);
    }
  }

  function updatePreloader() {
    const progress = Math.round((loadedImagesCount / totalFrames) * 100);
    preloaderStatus.textContent = `INITIALIZING SYSTEM... ${progress}%`;
    preloaderBar.style.width = `${progress}%`;
  }

  function onPreloadingComplete() {
    isLoaded = true;
    // Fade out preloader screen
    preloader.classList.add("fade-out");
    setTimeout(() => {
      preloader.style.display = "none";
    }, 800);

    // Initial render
    resizeCanvas();
    drawFrame(images[0]);
    
    // Start RAF rendering loop
    requestAnimationFrame(renderLoop);
  }

  // --- Canvas Rendering & Cover Resizing ---
  function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    // Scale matching CSS display size
    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    
    // Re-draw current frame immediately on resize to prevent flash
    const frameIndex = Math.max(0, Math.min(totalFrames - 1, Math.round(currentFrame)));
    if (images[frameIndex] && isLoaded) {
      drawFrame(images[frameIndex]);
    }
  }

  function drawFrame(img) {
    if (!img || !img.complete) return;
    
    const canvasRatio = canvas.width / canvas.height;
    const imgRatio = img.width / img.height;
    
    let sx = 0;
    let sy = 0;
    let sWidth = img.width;
    let sHeight = img.height;
    
    // Cover calculations (like background-size: cover)
    if (canvasRatio > imgRatio) {
      // Canvas is wider than image (crop height)
      sHeight = img.width / canvasRatio;
      sy = (img.height - sHeight) / 2;
    } else {
      // Canvas is taller than image (crop width)
      sWidth = img.height * canvasRatio;
      sx = (img.width - sWidth) / 2;
    }
    
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(
      img,
      sx, sy, sWidth, sHeight,        // Source rect
      0, 0, canvas.width, canvas.height // Dest rect
    );
  }

  // --- Interactive Control & Coordinate Mapping ---
  function updateTargetFrame() {
    if (!isLoaded) return;
    
    const scrollTop = window.scrollY;
    const trackTop = heroTrack.offsetTop;
    const trackHeight = heroTrack.offsetHeight;
    const windowHeight = window.innerHeight;
    
    // The scroll distance over which the animation occurs
    const activeRange = trackHeight - windowHeight;
    const relativeScroll = scrollTop - trackTop;
    
    let progress = relativeScroll / activeRange;
    // Clamp progress between 0 and 1
    progress = Math.max(0, Math.min(1, progress));
    
    targetFrame = progress * (totalFrames - 1);
  }

  // --- Touch and Swipe Coordination for Mobile ---
  let touchStartY = 0;
  let touchStartScrollY = 0;
  
  heroTrack.addEventListener("touchstart", (e) => {
    touchStartY = e.touches[0].clientY;
    touchStartScrollY = window.scrollY;
  }, { passive: true });
  
  heroTrack.addEventListener("touchmove", (e) => {
    const touchCurrentY = e.touches[0].clientY;
    const deltaY = touchStartY - touchCurrentY;
    
    // Coordinated swiping: programmatically scroll window in response to swipe drag.
    // 1.25x speed factor makes the response feel punchy and natural.
    window.scrollTo(0, touchStartScrollY + deltaY * 1.25);
  }, { passive: true });

  // --- Smooth LERP Render Loop ---
  function renderLoop() {
    // Linear Interpolation (LERP) formula: current = current + (target - current) * lerpFactor
    // A factor of 0.15 gives a silky smooth glide with subtle momentum deceleration
    const diff = targetFrame - currentFrame;
    
    if (Math.abs(diff) > 0.001) {
      currentFrame += diff * 0.15;
      
      const frameIndex = Math.max(0, Math.min(totalFrames - 1, Math.round(currentFrame)));
      drawFrame(images[frameIndex]);
    }
    
    updateTextOverlays(currentFrame);
    
    requestAnimationFrame(renderLoop);
  }

  // --- Overlay Text Fading Control ---
  function updateTextOverlays(frame) {
    // Map frame ranges (total 40 frames: 0 to 39) to active text slides
    if (frame <= 12) {
      // Watch Focus (Slide 1 active, 2 & 3 in future)
      if (!slide1.classList.contains("active")) {
        slide1.classList.add("active");
        slide1.classList.remove("exit");
        
        slide2.classList.remove("active");
        slide2.classList.remove("exit");
        
        slide3.classList.remove("active");
        slide3.classList.remove("exit");
      }
    } else if (frame > 12 && frame <= 26) {
      // Transition Focus (Slide 2 active, 1 in past, 3 in future)
      if (!slide2.classList.contains("active")) {
        slide1.classList.remove("active");
        slide1.classList.add("exit");
        
        slide2.classList.add("active");
        slide2.classList.remove("exit");
        
        slide3.classList.remove("active");
        slide3.classList.remove("exit");
      }
    } else {
      // Shoe Focus (Slide 3 active, 1 & 2 in past)
      if (!slide3.classList.contains("active")) {
        slide1.classList.remove("active");
        slide1.classList.add("exit");
        
        slide2.classList.remove("active");
        slide2.classList.add("exit");
        
        slide3.classList.add("active");
        slide3.classList.remove("exit");
      }
    }
  }

  // --- Event Listeners ---
  window.addEventListener("scroll", updateTargetFrame);
  window.addEventListener("resize", resizeCanvas);

  // --- UI Interactivity ---

  // Navbar Scroll Styling
  window.addEventListener("scroll", () => {
    if (window.scrollY > 50) {
      navbar.classList.add("scrolled");
    } else {
      navbar.classList.remove("scrolled");
    }
  });

  // Mobile Menu Drawer Toggle
  btnMenuToggle.addEventListener("click", () => {
    const isOpen = mobileNav.classList.contains("open");
    if (isOpen) {
      mobileNav.classList.remove("open");
      btnMenuToggle.textContent = "menu";
    } else {
      mobileNav.classList.add("open");
      btnMenuToggle.textContent = "close";
    }
  });

  // Close Mobile Menu on Link Click
  document.querySelectorAll(".mobile-nav-link").forEach(link => {
    link.addEventListener("click", () => {
      mobileNav.classList.remove("open");
      btnMenuToggle.textContent = "menu";
    });
  });

  // Dynamic Navbar Link Highlighting on Scroll
  const sections = document.querySelectorAll("section");
  const navLinks = document.querySelectorAll(".nav-menu .nav-link");

  window.addEventListener("scroll", () => {
    let currentSectionId = "";
    const scrollPos = window.scrollY + 100; // offset

    sections.forEach(section => {
      const top = section.offsetTop;
      const height = section.offsetHeight;
      if (scrollPos >= top && scrollPos < top + height) {
        currentSectionId = section.getAttribute("id");
      }
    });

    navLinks.forEach(link => {
      link.classList.remove("active");
      if (link.getAttribute("href") === `#${currentSectionId}`) {
        link.classList.add("active");
      }
    });
  });

  // Scroll Reveal Observer for Our Story Section
  const revealOptions = {
    threshold: 0.2,
    rootMargin: "0px 0px -50px 0px"
  };

  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("visible");
        revealObserver.unobserve(entry.target);
      }
    });
  }, revealOptions);

  const storyContent = document.getElementById("brand-story-text-container");
  const storyImage = document.getElementById("brand-story-image-container");
  
  if (storyContent) revealObserver.observe(storyContent);
  if (storyImage) revealObserver.observe(storyImage);

  // --- Add to Bag Selector Logic ---
  function hookUpAddToCartButtons() {
    document.querySelectorAll(".btn-hover-bag").forEach(btn => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        
        const card = btn.closest(".product-card");
        if (!card) return;

        const detailLinkEl = card.querySelector('a[href*="product.html"]');
        if (!detailLinkEl) return;
        const href = detailLinkEl.getAttribute("href");
        const urlParams = new URLSearchParams(href.split("?")[1]);
        const productId = urlParams.get("id");
        
        const imageSrc = card.querySelector(".product-card-image-wrapper img").getAttribute("src");
        const title = card.querySelector(".product-card-title").textContent.trim();
        const priceText = card.querySelector(".product-card-price").textContent.trim();
        const price = parseFloat(priceText.replace(/[^0-9.]/g, ""));
        const categoryText = card.querySelector(".product-card-category").textContent.trim();
        
        const isWatch = categoryText.toLowerCase().includes("timepiece") || 
                        categoryText.toLowerCase().includes("watches") || 
                        price > 300;
                        
        const defaultSize = isWatch ? "41mm" : "US 9";
        const defaultColor = isWatch ? "Standard" : "Default";

        const cartItem = {
          id: productId,
          title: title,
          price: price,
          priceStr: priceText,
          image: imageSrc,
          category: categoryText,
          color: defaultColor,
          size: defaultSize,
          quantity: 1
        };

        let cart = JSON.parse(localStorage.getItem("truefit_cart")) || [];
        const existingIdx = cart.findIndex(item => item.id === cartItem.id && item.color === cartItem.color && item.size === cartItem.size);
        if (existingIdx > -1) {
          cart[existingIdx].quantity += 1;
        } else {
          cart.push(cartItem);
        }
        localStorage.setItem("truefit_cart", JSON.stringify(cart));

        // Visual feedback
        const originalText = btn.textContent;
        btn.textContent = "ADDED TO BAG";
        btn.style.backgroundColor = "var(--color-electric-blue)";
        
        setTimeout(() => {
          btn.textContent = originalText;
          btn.style.backgroundColor = "";
        }, 2000);

        showToast(`${title} added to bag.`);
      });
    });
  }

  function showToast(msg) {
    const existingToast = document.querySelector(".tf-toast");
    if (existingToast) existingToast.remove();
    
    const toast = document.createElement("div");
    toast.className = "tf-toast";
    toast.textContent = msg;
    toast.style.position = "fixed";
    toast.style.bottom = "24px";
    toast.style.right = "24px";
    toast.style.backgroundColor = "var(--color-primary)";
    toast.style.color = "var(--color-pure-white)";
    toast.style.padding = "16px 24px";
    toast.style.fontFamily = "var(--font-body)";
    toast.style.fontSize = "12px";
    toast.style.fontWeight = "600";
    toast.style.letterSpacing = "0.05em";
    toast.style.zIndex = "1000";
    toast.style.transition = "opacity 0.5s ease";
    document.body.appendChild(toast);
    
    setTimeout(() => {
      toast.style.opacity = "0";
      setTimeout(() => toast.remove(), 500);
    }, 2000);
  }

  // --- Initial Activation ---
  preloadImages();
  hookUpAddToCartButtons();

  // Basic Search Redirection
  const navSearch = document.getElementById("nav-search-input");
  if (navSearch) {
    navSearch.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const query = navSearch.value.trim().toLowerCase();
        if (query.includes("shoe") || query.includes("runner") || query.includes("footwear") || query.includes("trainer")) {
          window.location.href = "footwear.html?search=" + encodeURIComponent(query);
        } else if (query.includes("watch") || query.includes("time") || query.includes("chrono") || query.includes("auto")) {
          window.location.href = "watches.html?search=" + encodeURIComponent(query);
        } else {
          alert("Search query did not match specific categories. Try searching 'shoes' or 'watches'.");
        }
      }
    });
  }
});
