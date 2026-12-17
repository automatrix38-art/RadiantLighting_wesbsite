RADIANT LIGHTING — HOSTINGER WEB APP

1. In Hostinger, choose Web App and upload this ZIP directly.
2. Use a temporary domain for the first deployment. Select Express if Hostinger
   asks for a framework. The app entry file is index.js, the start command is
   npm start, and the app reads the port provided by the host.
3. Check the homepage, a product gallery, search, and the contact form.
4. Run npm ci and npm run build before packaging. Commit public/sitemap.xml
   after adding pages. Hostinger can serve that file without going through Express.
5. Preserve the Host header and enable HTTPS redirection in Hostinger. Only
   radiantlighting.pk is indexable. SITE_URL is no longer required. Check the
   live homepage, a product, robots.txt and sitemap.xml after any deployment.

This package includes the public site and the catalogue as they appeared at
export time. It serves search and the visible catalogue sort options locally.
The contact form opens a draft in WhatsApp for the visitor to send.

The ZIP contains no Wagtail editor, database, admin logins or historical
enquiries. Catalogue editing and photo uploads need a separate CMS migration.
Keep the original PythonAnywhere database and uploads for that migration.
