# Buckhurst.org

David Buckhurst's homepage. GitHub Pages builds it with Jekyll from `main`: push and it goes live at http://www.buckhurst.org.

## Changing things

- **Games, Escape Rooms, Astro:** add a Markdown file to `_games`, `_escape-rooms` or `_astro`. `order` sets its position and `short` is an optional shorter name for the circle. For a picture, put it in `assets/images` and name it in `image`. Add a full-size copy as `full` to make the picture link to it.
- **About text:** `about.html`.
- **Contact details:** set `email` and `github` in `_config.yml`. Blank ones are not shown.
- **Sections:** listed in `_data/sections.yml`. A new one also needs a page like `games.html` and an entry in `_config.yml`.
- **Greys:** the first line of `assets/site.css`.

The front page shows up to six items in each section. The section pages list everything.

## Previewing locally

With Jekyll installed (`gem install jekyll`, needs a recent Ruby):

```bash
jekyll serve
```
