MICOWEB SOLUTIONS — WEBSITE CARDS ADMIN
========================================

PURPOSE
-------
This is the existing MICOWEB website and its partner portal rebuilt to manage
ONLY the cards displayed on the public main website. It is not an order-management
system and contains no orders, stock, delivery, workers, payroll, customer CRM,
inquiries or quotations menu.

PORTAL MENU
-----------
1. Services cards — add/edit/delete, reorder, feature, publish or hide service cards.
2. Pricing cards — add/edit/delete pricing tiers with one-time setup fees AND
   recurring monthly/yearly fees, feature lists, display order and publish toggle.
3. Portfolio cards — add/edit/delete project cards, upload cover images, set status,
   website URL, technologies, display order and publish toggle.

AUTHENTICATION
--------------
- Uses the configured Supabase project and publishable key.
- Partner access is checked against public.partner_members.
- Both provisioned partners have equal permissions.
- No email verification flow and no password-reset UI, as requested.
- No public partner registration.

SETUP
-----
Use the existing Supabase project. The supplied schema files are retained for the
current website data model and existing partner access:
1. If the tables/policies already exist, do NOT rerun SQL unnecessarily.
2. If setting up fresh, run supabase/FULL_DATABASE_SETUP.sql.
3. Run supabase/PARTNER_ACCESS.sql only if the current owner membership is missing.
4. Configure supabase-config.js with the project's URL and publishable key.
5. Serve the folder using a local static server, then open admin.html.
6. Open index.html to check the public website.

IMPORTANT
---------
The portal UI exposes only the three public card collections. Existing database
tables for other website functions are retained for compatibility with the
public website/schema, but they are not available as portal modules.
The public site's contact/inquiry form remains separate from the portal menu.

Image uploads use the existing Supabase Storage bucket: micoweb-public.

PRICING CATEGORIES
------------------
Each pricing plan has a Category field. Enter names such as Web Development
or Order Management Systems. The public website generates category filter
buttons automatically; there is no All Plans button. For an existing database,
run supabase/ADD_PRICING_CATEGORY.sql once.

IMPORTANT PRICING CATEGORY SETUP
--------------------------------
For an existing Supabase database, run supabase/ADD_PRICING_CATEGORY.sql ONCE.
This adds/backfills the category column. Then open each existing pricing plan in
the partner portal and set its category to Web Development, Order Management
Systems, etc. Save and publish. The public page creates one horizontal button
per category; there is intentionally no All Plans button.
