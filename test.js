const { chromium } = require('playwright');
const http = require('http');
const serveStatic = require('serve-static');
const finalhandler = require('finalhandler');

const serve = serveStatic('./');
const server = http.createServer((req, res) => {
  serve(req, res, finalhandler(req, res));
});

server.listen(3000, async () => {
  console.log('Server started on port 3000');
  let browser;
  try {
    browser = await chromium.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
    const page = await browser.newPage();

    // Set up request interception to stub out the API calls to OMDB and TMDB so we don't need real API keys
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (url.includes('omdbapi.com')) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            Response: "True",
            totalResults: "4",
            Search: [
              { Title: "Movie A", Year: "2000", imdbID: "tt001", Poster: "N/A" },
              { Title: "Movie B", Year: "2010", imdbID: "tt002", Poster: "N/A" },
              { Title: "Movie C", Year: "2020", imdbID: "tt003", Poster: "N/A" },
              { Title: "Movie D", Year: "2022-", imdbID: "tt004", Poster: "N/A" }
            ]
          })
        });
        return;
      }
      if (url.includes('themoviedb.org')) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
               results: [{ id: 123, vote_average: 8.5 }],
               vote_average: 8.5
            })
          });
          return;
      }
      await route.continue();
    });

    await page.goto('http://localhost:3000');

    // Test styling on the select element
    const select = page.locator('#year-filter');
    const selectBox = await select.boundingBox();
    console.log('Select box height:', selectBox.height);
    if (selectBox.height < 40) {
      console.error('Select box height seems too small, expected padding to make it larger.');
      process.exitCode = 1;
      return;
    }

    // Search with "Any Year"
    await page.fill('#search-input', 'Test');
    await page.click('#search-btn');

    // Wait for results
    await page.waitForSelector('.movie-card', { timeout: 2000 });
    let cards = await page.locator('.movie-card').count();
    console.log('Cards with Any Year:', cards);
    if (cards !== 4) throw new Error('Expected 4 cards');

    // Select 2010
    await page.selectOption('#year-filter', '2010');
    // Wait for search to re-run and render less cards
    await page.waitForTimeout(500); // give time for the re-render
    cards = await page.locator('.movie-card').count();
    console.log('Cards with 2010:', cards);
    if (cards !== 3) throw new Error(`Expected 3 cards, got ${cards}`);

    // Select 2021
    await page.selectOption('#year-filter', '2021');
    await page.waitForTimeout(500);
    cards = await page.locator('.movie-card').count();
    console.log('Cards with 2021:', cards);
    if (cards !== 1) throw new Error(`Expected 1 card, got ${cards}`);

    console.log('All tests passed');
  } catch(e) {
    console.error('Test failed:', e);
    process.exitCode = 1;
  } finally {
    if (browser) await browser.close();
    server.close();
  }
});
