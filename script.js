document.addEventListener('DOMContentLoaded', () => {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let lenis = null;

  // 0. Lenis Smooth Inertia Scrolling (Awwwards-style)
  const initLenisScroll = () => {
    if (prefersReducedMotion || typeof Lenis === 'undefined') return;

    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5
    });

    const raf = (time) => {
      lenis.raf(time);
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);

    document.querySelectorAll('a[href^="#"]').forEach(anchor => {
      anchor.addEventListener('click', (e) => {
        const targetId = anchor.getAttribute('href');
        if (!targetId || targetId === '#') return;
        const targetEl = document.querySelector(targetId);
        if (targetEl) {
          e.preventDefault();
          lenis.scrollTo(targetEl, { offset: -24 });
        }
      });
    });
  };
  initLenisScroll();

  const hasFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  // 4. 3D Card Tilt & Radial Spotlight
  const initCardTilt = () => {
    if (prefersReducedMotion || !hasFinePointer) return;

    const cards = document.querySelectorAll('.project-card, .bento-item, .partner-card');
    cards.forEach(card => {
      const reflection = card.querySelector('.light-reflection');

      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        card.style.setProperty('--mouse-x', `${x}px`);
        card.style.setProperty('--mouse-y', `${y}px`);

        const centerX = rect.width / 2;
        const centerY = rect.height / 2;

        const rotateX = ((y - centerY) / centerY) * -4;
        const rotateY = ((x - centerX) / centerX) * 4;

        card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-4px)`;

        if (reflection) {
          reflection.style.background = `radial-gradient(circle at ${x}px ${y}px, rgba(255,255,255,0.15), transparent 50%)`;
        }
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform = 'perspective(1000px) rotateX(0) rotateY(0) translateY(0)';
        card.style.transition = 'transform 0.5s ease';
        setTimeout(() => {
          card.style.transition = '';
        }, 500);
      });
    });
  };
  initCardTilt();

  // 5. Magnetic Buttons
  const initMagneticButtons = () => {
    if (prefersReducedMotion || !hasFinePointer) return;

    const buttons = document.querySelectorAll('.magnetic-btn');
    buttons.forEach(btn => {
      btn.addEventListener('mousemove', (e) => {
        const rect = btn.getBoundingClientRect();
        const h = rect.width / 2;
        const v = rect.height / 2;

        const x = e.clientX - rect.left - h;
        const y = e.clientY - rect.top - v;

        const moveX = (x / h) * 12;
        const moveY = (y / v) * 12;

        btn.style.transform = `translate(${moveX}px, ${moveY}px)`;
      });

      btn.addEventListener('mouseleave', () => {
        btn.style.transform = 'translate(0px, 0px)';
      });
    });
  };
  initMagneticButtons();

  // 6. Scroll Reveals (Intersection Observer)
  const initScrollReveals = () => {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('active');
          if (entry.target.classList.contains('project-card')) {
            entry.target.classList.add('active-border');
          }
          
          // Clear stagger delay after reveal so hover effects remain instant
          if (entry.target.style.transitionDelay) {
            setTimeout(() => {
              entry.target.style.transitionDelay = '0s';
            }, 900);
          }

          // Trigger stats counter
          if (entry.target.classList.contains('stat-card')) {
            const statNode = entry.target.querySelector('.stat-number');
            if (statNode && !statNode.classList.contains('counted')) {
              statNode.classList.add('counted');
              const target = parseInt(statNode.getAttribute('data-target'));
              let count = 0;
              const increment = target / 60;
              
              const updateCount = () => {
                count += increment;
                if (count < target) {
                  statNode.innerText = Math.ceil(count) + '+';
                  requestAnimationFrame(updateCount);
                } else {
                  statNode.innerText = target + '+';
                }
              };
              updateCount();
            }
          }
        }
      });
    }, { threshold: 0.1 });

    document.querySelectorAll('.bento-grid .bento-item, .partners-grid .partner-card, .projects-list .project-card').forEach((card, idx) => {
      card.style.transitionDelay = `${(idx % 3) * 0.08}s`;
    });

    document.querySelectorAll('.reveal').forEach(el => observer.observe(el));
  };
  initScrollReveals();

  // 6b. Dynamic Hero Scroll Parallax
  const initScrollDynamics = () => {
    if (prefersReducedMotion) return;
    const heroContent = document.getElementById('hero-content');
    if (!heroContent) return;

    const updateDynamics = () => {
      const y = window.scrollY;
      const vh = window.innerHeight || 800;

      if (y <= 0) {
        heroContent.style.transform = '';
        heroContent.style.opacity = '';
      } else {
        const progress = Math.min(1, Math.max(0, y / (vh * 0.85)));
        heroContent.style.transform = `translate3d(0, ${progress * 55}px, 0) scale(${1 - progress * 0.05})`;
        heroContent.style.opacity = `${Math.max(0, 1 - progress * 1.15)}`;
      }
    };

    window.addEventListener('scroll', () => requestAnimationFrame(updateDynamics), { passive: true });
    updateDynamics();
  };
  initScrollDynamics();

  // 7. Navigation: Scroll Blur, Progress Bar, Active Link & Mobile Drawer
  const initNavigation = () => {
    const navbar = document.querySelector('.navbar');
    const progressBar = document.getElementById('scroll-progress');
    const navToggle = document.getElementById('nav-toggle');
    const mobileMenu = document.getElementById('mobile-menu');
    const navLinks = document.querySelectorAll('.nav-link');
    const sections = document.querySelectorAll('section[id]');

    const onScroll = () => {
      if (navbar) {
        navbar.classList.toggle('scrolled', window.scrollY > 50);
      }
      if (progressBar) {
        const docHeight = document.documentElement.scrollHeight - window.innerHeight;
        const progress = docHeight > 0 ? (window.scrollY / docHeight) * 100 : 0;
        progressBar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
      }
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();

    if (sections.length && navLinks.length) {
      const sectionObserver = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const id = entry.target.getAttribute('id');
            navLinks.forEach(link => {
              link.classList.toggle('active', link.getAttribute('data-section') === id);
            });
          }
        });
      }, { rootMargin: '-40% 0px -45% 0px' });

      sections.forEach(sec => sectionObserver.observe(sec));
    }

    if (navToggle && mobileMenu) {
      const closeMenu = () => {
        navToggle.classList.remove('active');
        mobileMenu.classList.remove('open');
        navToggle.setAttribute('aria-expanded', 'false');
        mobileMenu.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
        if (lenis) lenis.start();
      };

      navToggle.addEventListener('click', () => {
        const isOpen = mobileMenu.classList.toggle('open');
        navToggle.classList.toggle('active', isOpen);
        navToggle.setAttribute('aria-expanded', String(isOpen));
        mobileMenu.setAttribute('aria-hidden', String(!isOpen));
        document.body.style.overflow = isOpen ? 'hidden' : '';
        if (lenis) {
          if (isOpen) lenis.stop();
          else lenis.start();
        }
      });

      mobileMenu.querySelectorAll('a').forEach(link => {
        link.addEventListener('click', closeMenu);
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && mobileMenu.classList.contains('open')) closeMenu();
      });
    }
  };
  initNavigation();

  // 8. Live Mumbai IST Clock
  const initMumbaiClock = () => {
    const clockEl = document.getElementById('mumbai-time');
    if (!clockEl) return;

    const updateClock = () => {
      try {
        const formatted = new Intl.DateTimeFormat('en-IN', {
          timeZone: 'Asia/Kolkata',
          hour: '2-digit',
          minute: '2-digit',
          hour12: true
        }).format(new Date());
        clockEl.textContent = `${formatted.toUpperCase()} IST`;
      } catch {
        clockEl.textContent = 'IST';
      }
    };

    updateClock();
    setInterval(updateClock, 30000);
  };
  initMumbaiClock();

  // 9. Copy Contact Info with Toast
  const initCopyButtons = () => {
    const toast = document.getElementById('toast');
    const copyButtons = document.querySelectorAll('.copy-chip[data-copy]');
    if (!copyButtons.length) return;

    let toastTimer;
    const showToast = (msg) => {
      if (!toast) return;
      toast.textContent = msg;
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
    };

    copyButtons.forEach(btn => {
      btn.addEventListener('click', async () => {
        const value = btn.getAttribute('data-copy');
        const originalText = btn.textContent;
        try {
          await navigator.clipboard.writeText(value);
          btn.textContent = 'Copied ✓';
          showToast(`Copied ${value}`);
        } catch {
          showToast(value);
        }
        setTimeout(() => {
          btn.textContent = originalText;
        }, 1800);
      });
    });
  };
  initCopyButtons();

  // 8. Typewriter
  const initTypewriter = () => {
    const headings = document.querySelectorAll('.typewriter-heading');
    headings.forEach(heading => {
      const text = heading.getAttribute('data-text');
      heading.textContent = '';
      let i = 0;
      
      const type = () => {
        if (i < text.length) {
          heading.textContent += text.charAt(i);
          i++;
          setTimeout(type, 50);
        } else {
          setTimeout(() => {
            heading.classList.add('done');
          }, 2000);
        }
      };
      
      setTimeout(type, 1000);
    });
  };
  initTypewriter();


  // 10. iOS-Style Expanding Modals
  const initModals = () => {
    const overlay = document.getElementById('modal-overlay');
    const expandables = document.querySelectorAll('.bento-expandable');
    
    const openModal = (modalId) => {
      const modal = document.getElementById(modalId);
      if (!modal || !overlay) return;
      
      overlay.classList.add('active');
      modal.classList.add('active');
      document.body.style.overflow = 'hidden';
      if (lenis) lenis.stop();
    };
    
    const closeAllModals = () => {
      document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
      overlay.classList.remove('active');
      document.body.style.overflow = '';
      if (lenis) lenis.start();
    };
    
    expandables.forEach(card => {
      card.addEventListener('click', () => {
        const modalId = card.getAttribute('data-modal');
        openModal(modalId);
      });
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          const modalId = card.getAttribute('data-modal');
          openModal(modalId);
        }
      });
    });
    
    overlay.addEventListener('click', closeAllModals);
    
    document.querySelectorAll('.modal-close').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllModals();
      });
    });
    
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeAllModals();
    });
  };
  initModals();
});
