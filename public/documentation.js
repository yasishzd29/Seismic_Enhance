    document.addEventListener("DOMContentLoaded", function () {

      // Keep navigation and portrait fallback compatible with script-src 'self'.
      const menu = document.querySelector('.menu-btn');
      menu?.addEventListener('click', () => document.querySelector('.sidebar')?.classList.toggle('open'));
      const portrait = document.querySelector('.author-avatar img');
      if (portrait) {
        const fallback = () => {
          portrait.style.display = 'none';
          portrait.parentNode.querySelector('.author-initials').style.display = 'flex';
        };
        portrait.addEventListener('error', fallback);
        if (portrait.complete && !portrait.naturalWidth) fallback();
      }

      // Copyright year
      const yr = new Date().getFullYear();
      document.querySelectorAll('#copy-year, .copy-yr').forEach(el => el.textContent = yr);

      // Render KaTeX
      if (typeof renderMathInElement === "function") renderMathInElement(document.body, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "\\(", right: "\\)", display: false }
        ],
        trust: false,
        throwOnError: false
      });

      // Scrollspy
      const allLinks = document.querySelectorAll('.sb-nav a');
      const allIds   = Array.from(allLinks)
                            .map(a => a.getAttribute('href').slice(1))
                            .filter(id => document.getElementById(id));

      const observer = new IntersectionObserver((entries) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            allLinks.forEach(l => l.classList.remove('active'));
            const link = document.querySelector(`.sb-nav a[href="#${entry.target.id}"]`);
            if (link) link.classList.add('active');
          }
        });
      }, { rootMargin: '-15% 0px -75% 0px' });

      allIds.forEach(id => {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      });

      // Close sidebar on mobile link click
      allLinks.forEach(link => {
        link.addEventListener('click', () => {
          document.querySelector('.sidebar').classList.remove('open');
        });
      });
    });
