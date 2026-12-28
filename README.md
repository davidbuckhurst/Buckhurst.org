# Buckhurst.org

David Buckhurst's homepage. GitHub Pages builds it with Jekyll from `main`: push and it goes live at https://www.buckhurst.org.

## Changing things

- **Games, Escape Rooms, Astro:** add a Markdown file to `_games`, `_escape-rooms` or `_astro`. Escape Rooms is a circle in Games (`_games/escape-rooms.md`) that opens the list of what is in `_escape-rooms`. `order` sets its position and `short` is an optional shorter name for the circle, and `menu` one for the menu at the top. For a picture, put it in `assets/images` and name it in `image`. For a photo that fills the width of its page, add a full-size copy as `full`, with its pixel width and height as `full_size`. Set `visit` to another site's address and the circle goes straight out to that site instead of opening a page here. `exit` picks the animation that plays once, on the click that opens the game itself: `spin`, `numbers`, `pixels`, `brush` or `shutdown`.
- **Travel:** add a Markdown file to `_travel` in the same way, with the address of the trip's own pages as `permalink`. Japan points at `/japan/` and New Zealand at `/new-zealand/`.
- **Fractals:** add a Markdown file to `_fractals`, as in `_fractals/mandelbrot.md`. `equation` names one of the equations at the top of `assets/fractal-worker.js`, so a new kind of fractal needs a function there too, and `start` is what shows before zooming in: the middle (`x` and `y`), and how much to fit in (`wide` and `tall`). `deepest` is how far it zooms: up to `"1e300"` for an equation that also has its deep functions there (`follow` and `near`), or leave it out for a trillion, which any equation can reach. The colours are in the same file. `assets/fractal.js` does the zooming and shares the drawing between several workers. The choices of how many pixels to draw are in `_layouts/fractal.html`, as a share of the screen's own.
- **World Map:** the brown dots are listed in `_data/world_been.yml`: just a name, latitude and longitude each. Theme parks are in `_data/parks.yml`, each with its list of rides (a coaster is a kind of ride, with its height, speed, inversions and maker; the kinds are in `_data/ride_types.yml`). They and have their own map, Coasters (`coasters.html`); both pages share `_includes/atlas.html`. Four or more close together make an area to zoom in to, worked out by the script. The red places, their summaries and links are in `_data/world_map.yml`. Add a place to a region with its latitude and longitude. A new region also needs its own spot on the whole map, as `x` and `y`. `assets/world-map.js` does the zooming, and the coasts in `_includes/world-map.svg` are drawn by hand.
- **Names on a photo:** an upright photo with a `full` copy can have `labels`, as in `_astro/andromeda.md`. The page then gets controls beside the photo that show and hide each one.
- **Starmap:** the photos are listed in `_data/starmap.yml`, each with its title, summary, catalogue numbers and distance (`catalogue` and `distance`, both optional), a small copy (`image`, 1200 pixels wide) and a large one (`full`), both in `assets/images/starmap` and without the camera's details, and the large one's size as `shape`. In `sky`, `ra` and `dec` are the position in degrees (right ascension from 0 to 360). Opening a photo moves the sky until its ring is at the left, with the text below and the whole photo to the right. On an upright phone or tablet the sky fills the screen and is swiped across. `size` and `pos` choose what shows in the ring. `page` adds a "Learn more" link to a page about the photo, as for Andromeda. `assets/starmap.js` does the zooming. The stars in `_includes/starmap.svg` come from the list in `assets/sky.js`; the constellation lines are drawn by hand. The Milky Way is a picture, `assets/images/milky-way.webp`. It is laid out like a Mercator world map, from 78 degrees north to 36 south, so the Pole Star is off the top.
- **Frames:** a full-size picture that is a regular grid of shots can have `frames`, as in `_astro/eclipse.md`. The page then gets a slider that shows them one at a time.
- **Night sky:** `assets/sky.js` draws the stars behind the front page. It guesses where the visitor is from their time zone.
- **About text:** `about.html`.
- **Contact details:** set `email` and `github` in `_config.yml`. Blank ones are not shown.
- **Sections:** listed in `_data/sections.yml`. A new one also needs a page like `games.html` and an entry in `_config.yml`. One that is a single page, such as About, only needs its `url`.
- **Japan:** the 2009 travel blog, one file per post in `japan`, with its own look in `_layouts/japan.html`. The stops and their patterns are in `_data/japan_stops.yml`, and the places on the route map are in `_data/japan_map.yml`. The coast in `_includes/japan-map.svg` is drawn by hand.
- **New Zealand:** the 2007 diary, one file per day in `new-zealand`, with its own look in `_layouts/new-zealand.html`. The parts of the trip and the places on both maps are in `_data/new_zealand.yml`; the maps in `_includes` are drawn by hand. `dates` and `drawings` hold the handwriting and sketches cut from the diary. `dates/short` has the same dates without the day names, for the front page. The contour pattern is `contours.svg`. `photos` holds the pictures, named after the camera's own numbers. To add another, put a copy 1200 pixels wide in `new-zealand/photos` and one 2000 wide in `new-zealand/photos/large`, both without the camera's details, and write `<figure class="photos"><span><a href="/new-zealand/photos/large/name.jpg"><img src="/new-zealand/photos/name.jpg" alt="..."></a></span></figure>` where it belongs in the day. `photo: name.jpg` at the top of the file is the one shown on the front page.
- **Copyright line:** `_includes/rights.html`. The year is the one the site was last built in; the travel sections give their own. Northwich and Painted have it beside "Leave the game", and Breach Terminal only in its code.
- **Robots:** `robots.txt` lets search engines in and asks AI training crawlers to stay out. `sitemap.xml` lists every page by itself.
- **Visitor counter:** GoatCounter, at https://buckhurst.goatcounter.com. The script is in `_includes/counter.html`; Northwich, Painted and Breach Terminal have their own copy in their `index.html`. It sets no cookies and skips local previews.
- **Greys:** the first line of `assets/site.css`.

The front page shows up to six items in each section. The section pages list everything.

## Previewing locally

With Jekyll installed (`gem install jekyll`, needs a recent Ruby):

```bash
jekyll serve
```
