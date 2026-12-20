/**
 * Blog Post Generator
 * Generates static HTML files from blog-posts.json for better SEO
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Read blog posts JSON from parent directory
const blogPosts = JSON.parse(fs.readFileSync('../blog-posts.json', 'utf8'));

// Content-hash cache-busting: the ?v= token is derived from the CSS file's
// actual contents, so editing the stylesheet and rebuilding automatically
// produces a fresh token — browsers pick up the new styling with no manual
// version bumping. Paths are relative to this script's dir (blog/_build).
function assetVersion(relPath) {
  try {
    // LF-normalised so a Windows (CRLF) checkout hashes the same as CI
    const text = fs.readFileSync(path.join(__dirname, relPath), 'utf8').replace(/\r\n/g, '\n');
    return crypto.createHash('md5').update(text).digest('hex').slice(0, 8);
  } catch (e) {
    console.warn(`⚠️  Could not hash ${relPath} (${e.message}); falling back to timestamp.`);
    return String(Date.now());
  }
}

const STYLE_VER = assetVersion('../../assets/f.css');       // shared site stylesheet (design F)
const BLOG_STYLE_VER = assetVersion('../blog-styles.css');  // blog-specific stylesheet

console.log(`🚀 Building ${blogPosts.length} blog post(s)...`);
console.log(`   f.css?v=${STYLE_VER} · blog-styles.css?v=${BLOG_STYLE_VER}`);

// Pixel size of a WebP or SVG hero, so the <img> reserves its space and nothing jumps
// when it loads. Read from the file's header; null when it cannot be read.
function imageSize(relPath) {
  try {
    const file = path.join(__dirname, '../..', relPath);
    if (relPath.endsWith('.svg')) {
      const vb = fs.readFileSync(file, 'utf8').match(/viewBox="[\d.\s-]*?\s([\d.]+)\s+([\d.]+)"/);
      return vb ? { w: Math.round(+vb[1]), h: Math.round(+vb[2]) } : null;
    }
    const b = fs.readFileSync(file);
    if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
    const chunk = b.toString('ascii', 12, 16);
    if (chunk === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
    if (chunk === 'VP8L') { const v = b.readUInt32LE(21); return { w: (v & 0x3fff) + 1, h: ((v >> 14) & 0x3fff) + 1 }; }
    if (chunk === 'VP8X') return { w: b.readUIntLE(24, 3) + 1, h: b.readUIntLE(27, 3) + 1 };
  } catch (e) { /* fall through: no size, the image still shows */ }
  return null;
}

// Social networks do not render SVG previews, so an SVG cover is swapped for the PNG
// rendered beside it (same name, .png), and a post with no cover uses the site card.
function shareImage(post) {
  const img = post.heroImage;
  if (!img) return 'images/steadydevs-og.png';
  if (/\.svg$/i.test(img)) {
    const png = img.replace(/\.svg$/i, '.png');
    return fs.existsSync(path.join(__dirname, '../..', png)) ? png : 'images/steadydevs-og.png';
  }
  return img;
}

// The page shows a WebP beside the JPEG when one exists (a tenth of the weight); the JPEG
// stays for og:image, which not every network reads as WebP.
function displayImage(relPath) {
  const webp = relPath.replace(/\.(jpe?g|png)$/i, '.webp');
  return webp !== relPath && fs.existsSync(path.join(__dirname, '../..', webp)) ? webp : relPath;
}

// Each post ends by pointing at what SteadyDevs offers on its topic. Before this, posts
// linked only to the home and contact pages: a reader of an e-invoice guide was never
// shown the e-invoice platform, and search engines saw no link from the topic to it.
function productCallout(post) {
  const tags = (post.tags || []).map(t => t.toLowerCase());
  const has = (...t) => t.some(x => tags.includes(x));
  let c;
  if (has('e-invoice', 'lhdn', 'myinvois', 'invoice')) c = {
    label: 'Filing e-invoices with LHDN?', href: '../einvoice.html', link: 'See the e-Invoice platform',
    demo: '../einvoice.html#demo',
    // Every e-invoice post links the free LHDN tools, so readers find them and search
    // engines see the topic pages pointing at them.
    tools: [['../myinvois-error-codes.html', 'MyInvois error codes explained'],
            ['../e-invoice-tin-checker.html', 'TIN and field checker'],
            ['../myinvois-code-lookup.html', 'MyInvois code lookup'],
            ['../e-invoice-json-checker.html', 'MyInvois JSON checker']],
    text: 'SteadyDevs e-Invoice connects your POS, ERP or spreadsheet to MyInvois. It checks every invoice against LHDN\'s rules before sending, files the monthly consolidated e-invoice for walk-in sales, and bills monthly with no lock-in.' };
  else if (has('venue booking', 'double booking')) c = {
    label: 'Taking bookings for courts, rooms or studios?', href: '../venue-booking.html', link: 'See Venue Booking',
    text: 'SteadyDevs Venue Booking is a WordPress plugin with live availability, approvals, automatic reminders and online payment at booking, so double bookings and no-shows stop costing you.' };
  else if (has('upkeep check')) c = {
    label: 'Which plugins on your site have gone quiet?', href: '../upkeep-check.html', link: 'See Upkeep Check',
    text: 'SteadyDevs Upkeep Check is a free WordPress plugin that finds closed, abandoned and untested plugins, checks your PHP version\'s support dates, and keeps a record of what changed before something broke.' };
  else if (has('steadypost', 'content migration')) c = {
    label: 'Importing posts or pages from a spreadsheet?', href: '../steadypost.html', link: 'See SteadyPost',
    text: 'SteadyPost is a free WordPress plugin that turns Excel or CSV rows into posts and pages, with a dry run, re-imports that never duplicate, and one-click undo.' };
  else if (/cloud/.test(post.slug)) c = {
    label: 'Cloud bill higher than it should be?', href: '../cloud-cost-audit.html', link: 'See the cloud cost audit',
    text: 'We review what you run and what you pay for, and show where the money goes, before you commit to a migration or a bigger plan.' };
  else c = {
    label: 'Keeping a business-critical system running?', href: '../solutions.html', link: 'See how we work',
    text: 'Our engineers stabilise, fix and extend legacy .NET, POS and in-house systems, without the risky rewrite.' };
  return `
      <aside class="f-callout f-callout--tip blog-product-callout">
        <span class="f-callout__label">${c.label}</span>
        <p>${c.text} <a href="${c.href}">${c.link} &rarr;</a>${c.demo ? ` <a href="${c.demo}">Or try the live demo, no sign-up &rarr;</a>` : ''}</p>${c.tools ? `
        <p>Free tools: ${c.tools.map(([href, name]) => `<a href="${href}">${name}</a>`).join(' &middot; ')}</p>` : ''}
      </aside>`;
}

// Helper: Estimate word count from content blocks
function estimateWordCount(content) {
  if (!content || !Array.isArray(content)) return 0;
  
  let text = '';
  content.forEach(block => {
    if (block.text) text += block.text + ' ';
    if (block.items && Array.isArray(block.items)) {
      text += block.items.join(' ') + ' ';
    }
    if (block.type === 'faq' && block.items) {
      block.items.forEach(item => {
        text += (item.question || '') + ' ' + (item.answer || '') + ' ';
      });
    }
  });
  
  return text.split(/\s+/).filter(word => word.length > 0).length;
}

// Helper: Convert date to ISO 8601 format with timezone
function toISO8601(dateString) {
  // Assume dates are in YYYY-MM-DD format, add time and timezone
  return dateString + 'T00:00:00+08:00';
}

// Helper: Determine article section from tags
function getArticleSection(tags) {
  if (!tags || tags.length === 0) return 'Software Development';
  
  const primaryTag = tags[0];
  const sectionMap = {
    'Legacy Systems': 'Legacy Systems Management',
    '.NET': 'Software Development',
    'Automation': 'Business Automation',
    'E-Invoice': 'Compliance & Regulation',
    'POS Systems': 'Business Systems',
    'Business Risk': 'Business Management',
    'Case Study': 'Success Stories'
  };
  
  return sectionMap[primaryTag] || 'Software Development';
}

// Helper: Detect if article is a guide/how-to
function isGuideArticle(title) {
  const guideKeywords = ['guide', 'how to', 'how-to', 'step-by-step', 'tutorial', 'what to do', 'now what'];
  const lowerTitle = title.toLowerCase();
  return guideKeywords.some(keyword => lowerTitle.includes(keyword));
}

// Helper: Extract how-to steps from content
function extractHowToSteps(content) {
  if (!content || !Array.isArray(content)) return [];
  
  const steps = [];
  let stepNumber = 1;
  
  content.forEach(block => {
    // Look for heading2 or heading3 that might be steps
    if ((block.type === 'heading2' || block.type === 'heading3') && block.text) {
      const text = block.text;
      // Check if it looks like a step
      if (text.match(/^(step|phase|week|month|day|first|second|third|\d+\.|\d+\))/i)) {
        steps.push({
          position: stepNumber++,
          name: text.replace(/^(step|phase|week|month|day)\s*\d*:?\s*/i, '').trim(),
          text: text
        });
      }
    }
  });
  
  return steps;
}

// HTML template
// Text placed inside an HTML attribute: a quote in a description would otherwise end
// the attribute early, and Google would read the description as empty.
function attr(text) {
  return String(text).replace(/&(?![a-z]+;|#d+;)/gi, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const livePosts = blogPosts
  .filter(p => p.published !== false)
  .sort((a, b) => b.date.localeCompare(a.date));

// Same pick as related-posts.js: most shared tags, then newest, top 3.
function relatedPostsSection(post) {
  const tags = post.tags || [];
  const related = livePosts
    .filter(p => p.id !== post.id)
    .map(p => ({ p, shared: tags.filter(t => (p.tags || []).includes(t)) }))
    .filter(r => r.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length || b.p.date.localeCompare(a.p.date))
    .slice(0, 3);
  if (!related.length) return '';

  const cards = related.map(({ p, shared }) => {
    const excerpt = p.excerpt.length > 120 ? p.excerpt.substring(0, 120) + '...' : p.excerpt;
    const img = p.heroImage
      ? `<img src="../${p.heroImage}" alt="${attr(p.heroImageAlt || p.title)}" class="related-card__img" loading="lazy">`
      : '';
    return `<a href="${p.slug}.html" class="f-card f-card--link related-card">${img}<h3 class="f-card__title related-card__title">${p.title}</h3><p class="f-card__text">${excerpt}</p><div class="f-tags">${shared.slice(0, 2).map(t => `<span class="f-tag">${t}</span>`).join('')}</div><div class="f-card__foot related-card__foot"><span>${p.readTime}</span><span>Read article →</span></div></a>`;
  }).join('');
  return `<section class="related-posts-section"><h2 class="related-posts-title">Continue reading</h2><div class="f-grid related-posts-grid">${cards}</div></section>`;
}

function generateHTML(post) {
  // Render content blocks
  let contentHTML = '';
  
  // Skip posts without content (standalone HTML files)
  if (!post.content || !Array.isArray(post.content)) {
    return null;
  }
  
  post.content.forEach(block => {
    switch (block.type) {
      case 'paragraph':
        contentHTML += `<p>${block.text}</p>\n`;
        break;
      case 'heading2':
        contentHTML += `<h2>${block.text}</h2>\n`;
        break;
      case 'heading3':
        contentHTML += `<h3>${block.text}</h3>\n`;
        break;
      case 'list':
        contentHTML += `<ul>${block.items.map(item => `<li>${item}</li>`).join('')}</ul>\n`;
        break;
      case 'orderedList':
        contentHTML += `<ol>${block.items.map(item => `<li>${item}</li>`).join('')}</ol>\n`;
        break;
      case 'warning':
        contentHTML += `<div class="warning-box"><p>${block.text}</p></div>\n`;
        break;
      case 'tip':
        contentHTML += `<div class="tip-box"><p>${block.text}</p></div>\n`;
        break;
      case 'cta':
        contentHTML += `
          <div class="cta-box">
            <h3>${block.title}</h3>
            <p>${block.text}</p>
            <a href="${block.buttonLink}" class="f-btn f-btn--primary cta-button">${block.buttonText}</a>
          </div>\n`;
        break;
      case 'image':
        contentHTML += `
          <figure class="blog-figure">
            <img src="../${block.src}" alt="${attr(block.alt)}">
            ${block.caption ? `<figcaption>${block.caption}</figcaption>` : ''}
          </figure>\n`;
        break;
      case 'faq':
        contentHTML += `
          <div class="faq-section">
            <h2>${block.title || 'Frequently Asked Questions'}</h2>
            ${block.items.map((item, index) => `
              <div class="faq-item" data-faq-index="${index}">
                <div class="faq-question">
                  <span class="faq-question-text">${item.question}</span>
                  <span class="faq-toggle">+</span>
                </div>
                <div class="faq-answer">
                  <p>${item.answer}</p>
                </div>
              </div>
            `).join('')}
          </div>\n`;
        break;
    }
  });

  // Hero image HTML
  // The hero is the largest thing painted: fetched first, at its real size.
  const heroSrc = post.heroImage ? displayImage(post.heroImage) : null;
  const heroSize = heroSrc ? imageSize(heroSrc) : null;
  const heroImageHTML = heroSrc
    ? `<img src="../${heroSrc}" alt="${attr(post.heroImageAlt || post.title)}" class="blog-hero-image"${heroSize ? ` width="${heroSize.w}" height="${heroSize.h}"` : ''} fetchpriority="high" decoding="async">`
    : '';

  // Calculate word count
  const wordCount = estimateWordCount(post.content);
  
  // Format dates
  const isoPublishDate = toISO8601(post.date);
  const isoModifiedDate = toISO8601(post.updated || post.date);

  // Search-facing title and description. seoTitle/metaDescription let the
  // <title> and snippet match how people actually search, while the on-page
  // H1 stays as written; both fall back to title/excerpt when absent.
  const seoTitle = post.seoTitle || post.title;
  const metaDescription = post.metaDescription || post.excerpt;

  // Get article section
  const articleSection = getArticleSection(post.tags);
  
  // Prepare tags for metadata
  const tagString = (post.tags || []).join(', ');
  
  // Check if this is a guide article
  const isGuide = isGuideArticle(post.title);
  const howToSteps = isGuide ? extractHowToSteps(post.content) : [];
  
  // Related posts are written in at build time so crawlers see the links without
  // running JS; related-posts.js only fills the box when it is empty.
  const relatedPostsHTML = `
    <div id="relatedArticles" data-current-post="${post.id}" data-current-tags='${JSON.stringify(post.tags || [])}'>${relatedPostsSection(post)}</div>`;
  
  // Generate HowTo schema if applicable
  const howToSchema = isGuide && howToSteps.length > 0 ? `
  
  <!-- HowTo Schema for Guide Content -->
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "name": "${post.title.replace(/"/g, '\\"')}",
    "description": "${post.excerpt.replace(/"/g, '\\"')}",
    "image": "https://steadydevs.com/${shareImage(post)}",
    "step": [
      ${howToSteps.map(step => `{
        "@type": "HowToStep",
        "name": "${step.name.replace(/"/g, '\\"')}",
        "text": "${step.text.replace(/"/g, '\\"')}",
        "position": ${step.position}
      }`).join(',\n      ')}
    ]
  }
  </script>` : '';

  // FAQPage schema from the post's FAQ block(s), so search engines and AI
  // answers can read the Q&A directly. JSON.stringify handles the escaping.
  const faqItems = (post.content || [])
    .filter(block => block.type === 'faq' && Array.isArray(block.items))
    .flatMap(block => block.items);
  const stripTags = str => String(str || '').replace(/<[^>]+>/g, '').trim();
  const faqSchema = faqItems.length > 0 ? `

  <!-- FAQPage Schema -->
  <script type="application/ld+json">
  ${JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqItems.map(item => ({
      '@type': 'Question',
      name: stripTags(item.question),
      acceptedAnswer: { '@type': 'Answer', text: stripTags(item.answer) }
    }))
  }, null, 2).replace(/\n/g, '\n  ')}
  </script>` : '';

  return `<!DOCTYPE html>
<html lang="en" data-design="f">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=5.0">
  <title>${seoTitle} | SteadyDevs</title>
  <meta name="description" content="${attr(metaDescription)}">
  
  <!-- Favicons -->
  <link rel="icon" type="image/svg+xml" href="../images/favicon.svg">
  <link rel="icon" type="image/png" sizes="32x32" href="../images/favicon.svg">
  <link rel="apple-touch-icon" sizes="180x180" href="../images/favicon.svg">
  
  <!-- Open Graph / Social Media Meta Tags -->
  <meta property="og:type" content="article">
  <meta property="og:url" content="https://steadydevs.com/blog/${post.slug}.html">
  <meta property="og:title" content="${attr(seoTitle)}">
  <meta property="og:description" content="${attr(metaDescription)}">
  <meta property="og:image" content="https://steadydevs.com/${shareImage(post)}">
  
  <!-- Twitter Card Meta Tags -->
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${attr(seoTitle)}">
  <meta name="twitter:description" content="${attr(metaDescription)}">
  <meta name="twitter:image" content="https://steadydevs.com/${shareImage(post)}">
  
  <!-- Canonical URL -->
  <link rel="canonical" href="https://steadydevs.com/blog/${post.slug}.html">
  
  <script>(function(){var t;try{t=localStorage.getItem("sd-theme")}catch(e){}if(t!=="light"&&t!=="dark")t=window.matchMedia&&matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";document.documentElement.setAttribute("data-theme",t)})()</script>
  <meta name="theme-color" content="#0A0B0F">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  ${heroSrc ? `<link rel="preload" as="image" href="../${heroSrc}" fetchpriority="high">` : ''}
  <link rel="preload" as="style" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=Chakra+Petch:wght@600;700&display=swap" onload="this.onload=null;this.rel='stylesheet'"><noscript><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=Chakra+Petch:wght@600;700&display=swap"></noscript>
  <link rel="stylesheet" href="../assets/f.css?v=${STYLE_VER}">
  <link rel="stylesheet" href="blog-styles.css?v=${BLOG_STYLE_VER}">
  
  <!-- Enhanced Article Schema (BlogPosting) with AI-friendly fields -->
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": "${post.title.replace(/"/g, '\\"')}",
    "alternativeHeadline": "${post.excerpt.replace(/"/g, '\\"').substring(0, 110)}",
    "image": "https://steadydevs.com/${shareImage(post)}",
    "datePublished": "${isoPublishDate}",
    "dateModified": "${isoModifiedDate}",
    "author": {
      "@type": "Person",
      "name": "SteadyDevs",
      "url": "https://steadydevs.com/about.html"
    },
    "publisher": {
      "@type": "Organization",
      "name": "SteadyDevs",
      "url": "https://steadydevs.com",
      "logo": {
        "@type": "ImageObject",
        "url": "https://steadydevs.com/images/SteadyDevsLogo.svg"
      }
    },
    "description": "${metaDescription.replace(/"/g, '\\"')}",
    "articleSection": "${articleSection}",
    "articleBody": "${post.excerpt.replace(/"/g, '\\"')}",
    "wordCount": ${wordCount},
    "inLanguage": "en-MY",
    "about": [
      ${(post.tags || []).slice(0, 3).map(tag => `{
        "@type": "Thing",
        "name": "${tag}"
      }`).join(',\n      ')}
    ],
    "mentions": [
      {
        "@type": "SoftwareApplication",
        "name": ".NET Framework"
      }
    ],
    "keywords": "${tagString.toLowerCase()}",
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": "https://steadydevs.com/blog/${post.slug}.html"
    },
    "speakable": {
      "@type": "SpeakableSpecification",
      "cssSelector": [".blog-hero h1", ".blog-content h2", ".blog-content p"]
    }
  }
  </script>${howToSchema}${faqSchema}
  
  <!-- Article Metadata -->
  <meta property="article:published_time" content="${isoPublishDate}">
  <meta property="article:modified_time" content="${isoModifiedDate}">
  <meta property="article:author" content="SteadyDevs">
  <meta property="article:section" content="${articleSection}">
  <meta property="article:tag" content="${attr(tagString)}">
  
  <!-- Alternate Language Tags -->
  <link rel="alternate" hreflang="en-my" href="https://steadydevs.com/blog/${post.slug}.html" />
  <link rel="alternate" hreflang="en" href="https://steadydevs.com/blog/${post.slug}.html" />
  
  <!-- Google Analytics -->
  <script>
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', 'G-5LRWB31H8T');
    // Fetched after the page has loaded, so it never competes with the content; calls
    // made before then wait in dataLayer and are sent when it arrives.
    addEventListener('load', function () {
      var s = document.createElement('script'); s.async = true;
      s.src = 'https://www.googletagmanager.com/gtag/js?id=G-5LRWB31H8T';
      document.head.appendChild(s);
    });
  </script>
</head>
<body>
  <a class="f-skip" href="#main">Skip to content</a>
  <div id="sd-site-nav"></div>
  <script src="../assets/site-nav.js?v=11"></script>
  <div id="sd-legacy-stubs" hidden><button id="menuToggle" type="button"></button><nav id="mainNav"></nav><div id="navOverlay"></div><div id="stickyCta"></div><button id="backToTop" type="button"></button></div>

  <!-- Post header: the site's navy hero band (f.css), so posts match the rest of the site. -->
  <section class="f-glow-top blog-hero">
    <div class="f-container f-page-hero">
      <nav class="f-breadcrumb" aria-label="Breadcrumb">
        <a href="../index.html">Home</a><span aria-hidden="true">/</span><a href="index.html">Blog</a><span aria-hidden="true">/</span><span>${post.title}</span>
      </nav>
      <h1 class="f-h1">${post.title}</h1>
      <p class="f-note">${post.dateDisplay} · ${post.readTime}</p>
    </div>
  </section>
  
  <!-- Breadcrumb Schema -->
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": [
      {
        "@type": "ListItem",
        "position": 1,
        "name": "Home",
        "item": "https://steadydevs.com/"
      },
      {
        "@type": "ListItem",
        "position": 2,
        "name": "Blog",
        "item": "https://steadydevs.com/blog/"
      },
      {
        "@type": "ListItem",
        "position": 3,
        "name": "${post.title}",
        "item": "https://steadydevs.com/blog/${post.slug}.html"
      }
    ]
  }
  </script>

  <div class="f-container blog-layout">
    <!-- TOC toggle for narrower screens -->
    <button type="button" class="toc-toggle-btn" id="tocToggle" aria-label="Show table of contents" aria-controls="blogToc">On this page</button>
    
    <!-- Table of Contents -->
    <aside class="blog-toc" id="blogToc" style="display: none;">
      <div class="blog-toc-title">On This Page</div>
      <ul class="blog-toc-list" id="tocList"></ul>
    </aside>
    
    <main class="blog-content" id="main">
      <article>
        ${heroImageHTML}
        ${contentHTML}
        ${productCallout(post)}
      </article>
      
      ${relatedPostsHTML}
    </main>
  </div>

  <section class="f-section--line f-glow-bottom">
    <div class="f-container f-cta">
      <h2 class="f-h2">Running into this in your own system?</h2>
      <p>Tell us what's going on. A senior engineer will reply with a written assessment, at no cost.</p>
      <div class="f-actions">
        <a class="f-btn f-btn--primary f-btn--glow" href="../contact.html">Book a consultation</a>
        <a class="f-btn f-btn--secondary" href="index.html">More articles</a>
      </div>
    </div>
  </section>

  <footer class="ff">
      <div class="f-container">
        <div class="ff__grid">
          <div class="ff__brand">
            <a href="../index.html" class="fh__logo"><svg class="fh__mark" viewBox="1 5 23 30" aria-hidden="true" focusable="false"><rect class="sd-b1" x="2" y="24" width="10" height="10" rx="2"/><rect class="sd-b2" x="13" y="18" width="10" height="16" rx="2"/><rect class="sd-b3" x="2" y="12" width="10" height="10" rx="2"/><rect class="sd-b4" x="13" y="6" width="10" height="10" rx="2"/></svg>SteadyDevs</a>
            <p>Software and engineering for systems Malaysian businesses can't afford to lose.</p>
          </div>
          <div class="ff__col">
            <h2>Offerings</h2>
            <ul>
              <li><a href="../solutions.html">Engineering services</a></li>
              <li><a href="../einvoice.html">EInvoice Platform</a></li>
              <li><a href="../venue-booking.html">Venue Booking</a></li>
              <li><a href="../steadypost.html">SteadyPost</a></li>
            </ul>
          </div>
          <div class="ff__col">
            <h2>Company</h2>
            <ul>
              <li><a href="../about.html">About</a></li>
              <li><a href="../portfolio.html">Case studies</a></li>
              <li><a href="../blog/index.html">Blog</a></li>
              <li><a href="../contact.html">Contact</a></li>
            </ul>
          </div>
          <div class="ff__col">
            <h2>More</h2>
            <ul>
              <li><a href="../pricing-terms.html">Pricing terms</a></li>
              <li><a href="../my-account.html">My account</a></li>
              <li><a href="https://www.linkedin.com/company/steadydevs">LinkedIn</a></li><li><a href="https://www.instagram.com/steady_devs/">Instagram</a></li><li><a href="https://www.youtube.com/channel/UCdZSnrJHX-vrr2dq8cI8Ilw">YouTube</a></li><li><a href="https://wa.me/60195184272">WhatsApp</a></li>
            </ul>
          </div>
          <div class="ff__col">
            <h2>Free tools</h2>
            <ul>
              <li><a href="../e-invoice-checker.html">Do I need to e-invoice?</a></li>
              <li><a href="../msic-code-lookup.html">MSIC code lookup</a></li>
              <li><a href="../microsoft-end-of-support-lookup.html">End-of-support lookup</a></li>
              <li><a href="../legacy-system-risk-scorecard.html">Risk scorecard</a></li>
              <li><a href="../free-tools.html">All free tools &rarr;</a></li>
            </ul>
          </div>
        </div>
        <div class="ff__base">
          <span>&copy; 2026 Steady Devs Solutions · SSM 202603092285</span>
          <span>Malaysia · Singapore</span>
        </div>
      </div>
    </footer>

  <script>
    // Generate Table of Contents
    function generateTableOfContents() {
      const content = document.querySelector('.blog-content article');
      const headings = content.querySelectorAll('h2, h3');
      const tocList = document.getElementById('tocList');
      const tocContainer = document.getElementById('blogToc');
      
      if (headings.length === 0) {
        return;
      }
      
      // Add IDs to headings
      headings.forEach((heading, index) => {
        if (!heading.id) {
          heading.id = \`heading-\${index}\`;
        }
      });
      
      // Build TOC
      let tocHTML = '';
      headings.forEach((heading) => {
        const level = heading.tagName.toLowerCase();
        const text = heading.textContent;
        const id = heading.id;
        
        tocHTML += \`
          <li class="blog-toc-item blog-toc-item-\${level}">
            <a href="#\${id}" class="blog-toc-link" data-target="\${id}">\${text}</a>
          </li>
        \`;
      });
      
      tocList.innerHTML = tocHTML;
      tocContainer.style.display = 'block';
      
      const tocToggleBtn = document.getElementById('tocToggle');
      if (window.innerWidth < 1100) {
        tocToggleBtn.style.display = 'block';
      }
      
      // Smooth scrolling
      const tocLinks = tocList.querySelectorAll('.blog-toc-link');
      tocLinks.forEach(link => {
        link.addEventListener('click', (e) => {
          e.preventDefault();
          const targetId = link.getAttribute('data-target');
          const targetElement = document.getElementById(targetId);
          if (targetElement) {
            targetElement.scrollIntoView({ behavior: 'smooth', block: 'start' });
            if (window.innerWidth < 1100) {
              tocContainer.classList.remove('toc-visible');
            }
          }
        });
      });
      
      setupScrollTracking(headings);
    }
    
    function setupScrollTracking(headings) {
      const tocLinks = document.querySelectorAll('.blog-toc-link');
      const tocContainer = document.getElementById('blogToc');
      
      function updateActiveLink() {
        const scrollPosition = window.scrollY + 120;
        let currentHeading = null;
        
        headings.forEach((heading) => {
          const headingTop = heading.offsetTop;
          if (scrollPosition >= headingTop) {
            currentHeading = heading;
          }
        });
        
        tocLinks.forEach(link => link.classList.remove('active'));
        
        if (currentHeading) {
          const activeLink = document.querySelector(\`[data-target="\${currentHeading.id}"]\`);
          if (activeLink) {
            activeLink.classList.add('active');
            
            // Auto-scroll TOC to keep active link visible
            const tocRect = tocContainer.getBoundingClientRect();
            const linkRect = activeLink.getBoundingClientRect();
            const tocScrollTop = tocContainer.scrollTop;
            
            // Check if active link is above visible area
            if (linkRect.top < tocRect.top) {
              tocContainer.scrollTop = tocScrollTop - (tocRect.top - linkRect.top) - 20;
            }
            // Check if active link is below visible area
            else if (linkRect.bottom > tocRect.bottom) {
              tocContainer.scrollTop = tocScrollTop + (linkRect.bottom - tocRect.bottom) + 20;
            }
          }
        }
      }
      
      let ticking = false;
      window.addEventListener('scroll', () => {
        if (!ticking) {
          window.requestAnimationFrame(() => {
            updateActiveLink();
            ticking = false;
          });
          ticking = true;
        }
      });
      
      updateActiveLink();
    }
    
    // FAQ Toggle
    function setupFaqToggles() {
      const faqQuestions = document.querySelectorAll('.faq-question');
      
      faqQuestions.forEach(question => {
        question.addEventListener('click', () => {
          const faqItem = question.parentElement;
          const isActive = faqItem.classList.contains('active');
          
          document.querySelectorAll('.faq-item').forEach(item => {
            item.classList.remove('active');
          });
          
          if (!isActive) {
            faqItem.classList.add('active');
          }
        });
      });
    }

    // Mobile Menu Toggle
    const menuToggle = document.getElementById('menuToggle');
    const navOverlay = document.getElementById('navOverlay');
    const mainNav = document.getElementById('mainNav');

    menuToggle.addEventListener('click', () => {
      menuToggle.classList.toggle('active');
      mainNav.classList.toggle('active');
      navOverlay.classList.toggle('active');
    });

    navOverlay.addEventListener('click', () => {
      menuToggle.classList.remove('active');
      mainNav.classList.remove('active');
      navOverlay.classList.remove('active');
    });
    
    // Close mobile menu when a nav link is clicked
    const navLinks = mainNav.querySelectorAll('a');
    navLinks.forEach(link => {
      link.addEventListener('click', () => {
        menuToggle.classList.remove('active');
        mainNav.classList.remove('active');
        navOverlay.classList.remove('active');
      });
    });
    
    // Back to Top
    const backToTop = document.getElementById('backToTop');
    
    window.addEventListener('scroll', () => {
      if (window.pageYOffset > 500) {
        backToTop.classList.add('visible');
      } else {
        backToTop.classList.remove('visible');
      }
    });
    
    backToTop.addEventListener('click', () => {
      window.scrollTo({
        top: 0,
        behavior: 'smooth'
      });
    });
    
    // TOC Toggle for Mobile/Tablet
    const tocToggleBtn = document.getElementById('tocToggle');
    const tocContainer = document.getElementById('blogToc');
    
    if (tocToggleBtn) {
      tocToggleBtn.addEventListener('click', () => {
        tocContainer.classList.toggle('toc-visible');
      });
      
      document.addEventListener('click', (e) => {
        if (window.innerWidth < 1100 && 
            !tocContainer.contains(e.target) && 
            !tocToggleBtn.contains(e.target) &&
            tocContainer.classList.contains('toc-visible')) {
          tocContainer.classList.remove('toc-visible');
        }
      });
      
      window.addEventListener('resize', () => {
        if (window.innerWidth >= 1100) {
          tocToggleBtn.style.display = 'none';
          tocContainer.classList.remove('toc-visible');
        } else if (tocContainer.style.display === 'block') {
          tocToggleBtn.style.display = 'block';
        }
      });
    }
    
    // Initialize
    generateTableOfContents();
    setupFaqToggles();
  </script>
  
  <!-- Dynamic Related Posts -->
  <script src="related-posts.js"></script>
</body>
</html>`;
}

// Generate HTML for each post and write to parent directory
let generatedCount = 0;
let skippedCount = 0;

blogPosts.forEach(post => {
  // Skip drafts - unpublished posts should not have a live page
  if (post.published === false) {
    console.log(`⏭️  Skipped: ${post.slug}.html (draft - published: false)`);
    skippedCount++;
    return;
  }

  const html = generateHTML(post);
  
  // Skip posts without content (standalone HTML files)
  if (html === null) {
    console.log(`⏭️  Skipped: ${post.slug}.html (no content array - using standalone HTML)`);
    skippedCount++;
    return;
  }
  
  const filename = `../${post.slug}.html`;
  fs.writeFileSync(filename, html);
  console.log(`✅ Generated: ${post.slug}.html`);
  generatedCount++;
});

// The blog index, topics page and related-posts box need titles, tags and excerpts, not
// bodies. Read from blog-posts.json they downloaded 200 KB of article text on every post.
const index = blogPosts.map(({ content, ...rest }) => rest);
fs.writeFileSync('../blog-index.json', JSON.stringify(index));
console.log(`✅ Generated: blog-index.json (${Math.round(JSON.stringify(index).length / 1024)} KB)`);

// The blog index lists posts from blog-index.json in JS, so without this /blog/ is an
// empty shell to a crawler and the posts have no static links. Every live post is written
// between the markers; the page script replaces it with its paged, filterable list.
const listHTML = livePosts.map(post => {
  const category = (post.tags && post.tags.length) ? post.tags[0] : 'Article';
  const thumb = post.heroImage
    ? `<img src="../${post.heroImage}" alt="${attr(post.heroImageAlt || post.title)}" loading="lazy">`
    : `<span class="bl-thumb-fallback" aria-hidden="true"></span>`;
  return `<a href="${post.slug}.html" class="f-card f-card--link bl-row"><div class="bl-thumb">${thumb}</div><div class="bl-body"><span class="f-mono f-small bl-cat">${category}</span><h3 class="f-card__title">${post.title}</h3><p class="f-card__text bl-clamp">${post.excerpt}</p><div class="bl-meta"><span>${post.dateDisplay} · ${post.readTime}</span><span>Read article →</span></div></div></a>`;
}).join('\n');
// "Get the highlights": the six newest posts as large cards in a sideways-scrolling rail.
const highlightsHTML = livePosts.slice(0, 6).map(post => {
  const category = (post.tags && post.tags.length) ? post.tags[0] : 'Article';
  return `<a href="${post.slug}.html"><span class="f-rail__kicker">${category}</span><span class="f-rail__title">${post.title}</span><span class="f-rail__text">${post.dateDisplay} · ${post.readTime}</span><span class="f-rail__go">Read the article</span></a>`;
}).join('\n');
const indexPath = '../index.html';
const indexHTML = fs.readFileSync(indexPath, 'utf8');
const listed = indexHTML.replace(
  /(<!-- static-list:start -->)[\s\S]*?(<!-- static-list:end -->)/,
  `$1\n${listHTML}\n$2`
).replace(
  /(<!-- highlights:start -->)[\s\S]*?(<!-- highlights:end -->)/,
  `$1\n${highlightsHTML}\n$2`
);
if (listed === indexHTML && !indexHTML.includes('<!-- static-list:start -->')) {
  console.warn('⚠️  blog/index.html has no static-list markers; post list not written.');
} else {
  fs.writeFileSync(indexPath, listed);
  console.log(`✅ Generated: index.html static list (${livePosts.length} posts)`);
}

console.log(`\n🎉 Done! Generated ${generatedCount} blog post(s), skipped ${skippedCount} standalone post(s).`);
console.log('\n📝 Next steps:');
console.log('   1. Review the generated HTML files');
console.log('   2. Test them locally');
console.log('   3. Commit and deploy to GitHub Pages');
