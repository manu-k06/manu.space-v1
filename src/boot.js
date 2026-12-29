// Paint the HTML and CSS loader before evaluating React or the WebGL code.
// Direct links and reduced motion skip the loader entirely.
async function loadPortfolio() {
  const screen = document.getElementById('opening');
  if (screen && !document.hidden) {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  }
  try {
    await import('./main.jsx');
  } catch (error) {
    // A failed chunk request must leave the static recovery link usable.
    screen?.remove();
    document.documentElement.classList.remove('opening-active');
    document.getElementById('root').inert = false;
    console.error('Portfolio startup failed', error);
  }
}

loadPortfolio();
