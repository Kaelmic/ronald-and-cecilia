RONALD & CECILIA
Wedding invitation, photo album and RSVP
Updated 2 January 2027

Guest site   https://ronaldandcecilia.primeridgestudios.com/
Dashboard    https://ronaldandcecilia.primeridgestudios.com/admin/
Repository   https://github.com/Kaelmic/ronald-and-cecilia

WEDDING DETAILS
---------------
Saturday, 12 June 2027 in Malta (Europe/Malta)
18:00  Ceremony at Verdi St. George’s Bay Marina
       Reception follows at the same venue
23:00  Celebration ends
RSVP by 30 April 2027

The invitation asks guests to wear what feels comfortable and sets no
required colour. Confirm any family-specific dress guidance separately.

SENDING INVITATIONS
-------------------
1. Sign in to the dashboard and open Invitations.
2. Create an invitation for each guest or household. The guest allowance
   includes the main guest. Give separate invitations to people who need
   to reply independently, even when their names match.
3. Copy the personal link or open the prepared WhatsApp message. Check the
   recipient, send the message and mark the invitation as sent.
4. Use Replies to track attendance and Messages to review guest notes.

The guest site address above opens the general invitation. For RSVPs, send
the complete personal link ending in /?invite=<token>. Keep it private.
Anyone with that link can access the invitation and change its response.

The link fills in the name. Each invitation has one RSVP, up to three
changes after the first submission, and one guestbook note with unlimited
edits. Editing a note does not use an RSVP change. Email is optional.
Guests can return through the same link to review their response.

USING THE ALBUM
---------------
Tap the wax seal. Petals appear behind the opening flaps and drift over
the cover. When the cover is ready, tap anywhere on it. The petals disappear,
the photograph develops and the album opens automatically.

Swipe left or right, or use the side arrows. Phones show one page at a time.
On desktop, drag a page or use the arrows. Scroll vertically on longer pages.
Tap a gallery photo to enlarge it. Swipe or use the viewer arrows to browse.
Close the viewer with the X or Escape.

Pages   Contents
 1–2    Our promises and And to you
 3–4    Schedule, calendar, Google Maps, directions and Waze
 5–8    Four scrapbook pages with a Skip to RSVP shortcut
 9–10   Countdown and RSVP
11–12   Message for the couple and Thank you

The music button pauses or resumes playback. If the browser blocks audio
when the seal opens, tap the music button.

LOCAL PREVIEW AND UPDATES
-------------------------
Open the repository folder in VS Code. Start Live Server from the root
index.html. The published site works without Live Server.

Local preview can still write to the live Supabase project. Use a dedicated
test invitation for submissions. For a visual preview without database
access, temporarily clear both CONFIG.supabase values in a local copy of
script.js. Restore them before publishing.

Keep images/, assets/, admin/ and CNAME in place. Replace only the files
included in a particular update. The slow-petals update uses loading.css
and loading.js. Keep the guest index.html separate from admin/index.html.

WHERE TO MAKE CHANGES
---------------------
index.html       Page structure, invitation text, intro photo and font links
script.js        CONFIG, story, gallery, navigation, countdown and guest forms
styles.css       Base layout, colours and page-turn styling
responsive.css   Phone and small-screen layout
album.css        Page typography, photos, countdown and guestbook
cover-vines.css  Decorative vines on the opening cover
loading.css      Envelope, text reveal, photo development and petal styling
loading.js       Opening sequence, timing and petal generation
music.js         Playlist and audio controls
admin/config.js  Dashboard settings and default invitation site address

Edit CONFIG in script.js for names, date, time zone, venue, dress code,
reply date and schedule. Keep the schedule and event times in sync.
The current map search uses the venue name plus Malta. Set venue.mapQuery
for a more precise destination. An explicit venue.mapUrl changes the Google
Maps button. Check directions and Waze separately.

PHOTO AND MUSIC FILES
---------------------
Keep filename spelling, spaces and capitalisation exact.

Opening photograph    images/30.jpg in index.html (#introPhoto)
Story photographs     CONFIG.story in script.js
Additional prints     images/8.jpg to images/29.jpg
Countdown             images/1.webp
Closing prints        images/31.jpg, images/32.jpg and images/33.jpg

Check photo 5 before publishing. CONFIG.story currently requests 5.jpg.
If the file in images/ is 5.webp, change that story entry to images/5.webp.
The other story entries use 2.webp, 3.webp, 4.webp, 6.webp and 7.webp.

Edit printGroups in script.js to change the groups and captions. Each row
starts at a photo number and advances once per caption, including blanks.
The addPrint helper uses WebP for numbers 1–7 and JPG for 8 onwards.
Story paths are listed separately. New gallery photos load as their spread
opens. Compress large files before uploading.

When changing the countdown photo, update both addPrint(portrait, ...)
in script.js and the .with-portrait background URL in album.css. This keeps
the background and enlarged photo in sync. Use background-position for the
countdown crop and object-position for framed images.

Current audio paths in music.js
  assets/Our Wedding Day.mp3
  assets/Our Wedding Day (1).mp3

OPENING ANIMATION
-----------------
Edit INTRO_SETTINGS in loading.js. Values are in milliseconds.
  crackMs         600    Delay from the seal tap to the opening flaps
  unfoldMs       5500    Flap animation duration
  coverAtMs      9000    Time from the seal tap until the cover accepts taps
  leaveMs        2800    Fade from the cover to the photo invitation
  photoHoldMs    8600    Time from the cover tap to the first page turn

The fade and photo hold overlap. The photo develops over six seconds.
For text delays, edit the final rules under “Slow cinematic pacing” in
loading.css. Those rules override the earlier reveal timings.

The closed envelope has no petals. In loading.js, addPetals controls the
count and fall duration. The current effect uses 18 petals on narrow screens
and 24 on wider screens. Each fall takes about 22–32 seconds. The animation
ends as soon as the cover is tapped. Reduced-motion mode skips the petals
and gives guests eight seconds to read the photo invitation.
A full page turn takes 2.6 seconds (FLIP_MS in script.js).

BEFORE PUBLISHING
-----------------
[ ] Check the seal, petals, text reveal, photo and music on a phone.
[ ] Browse all 12 pages and check the photo crops, especially photo 5.
[ ] Test the gallery, Skip to RSVP, countdown, calendar and map links.
[ ] With a test link, check the prefilled name and submit a reply. Edit it
    once and confirm “RSVP updated” appears. Edit the same guestbook note.
[ ] Confirm the dashboard shows the correct reply and a single note.
[ ] Keep passwords, Supabase secret keys, invitation links and guest exports
    out of the public repository. Use only a publishable key in browser code.

GitHub Pages publishes from main. Review git status and stage only the
intended files. For a documentation-only update, run from the project root:

  git add -- README.txt
  git diff --cached --stat
  git commit -m "Update wedding invitation and dashboard guide"
  git push origin main

After publishing website changes, check the live site in a private browser
window. If an update looks stale, check the Pages deployment and the CSS
or JavaScript version query strings in index.html.
