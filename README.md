# Online Shop – Google Sheets Backend

A lightweight online shopping platform with a customer storefront and an admin portal. The application uses **Google Sheets as its database**, **Google Drive for product image storage**, and **Google Apps Script as the API layer** connecting the frontend to Google services.

Customers can browse products, manage their cart and wishlist, place orders, and send order details through WhatsApp. Administrators can manage products, inventory, coupons, and customer orders through a dedicated admin portal.

No traditional backend server is required.

---

## Table of Contents

- [Features](#features)
- [System Architecture](#system-architecture)
- [How the System Works](#how-the-system-works)
- [Technology Stack](#technology-stack)
- [Database Structure](#database-structure)
- [Customer Order Flow](#customer-order-flow)
- [Order Status Lifecycle](#order-status-lifecycle)
- [Project Structure](#project-structure)
- [Installation and Setup](#installation-and-setup)
- [Admin Portal](#admin-portal)
- [Security](#security)
- [Future Improvements](#future-improvements)
- [License](#license)

---

## Features

### Customer Storefront

- Browse products with pictures, prices, categories, and sub-categories.
- View individual product details.
- Sort products alphabetically (A–Z).
- Sort products by price (low to high).
- Add products to a wishlist.
- Add products to a shopping cart.
- Save cart and wishlist data using browser local storage.
- Checkout with location-based courier company selection.
- Automatic delivery cost and total calculation.
- Multiple payment methods:
  - Cash on Delivery (COD)
  - Bank Transfer
- Apply discount coupons.
- Generate a unique order number for every order.
- Generate downloadable PDF order summaries.
- Send order details through WhatsApp.
- Track order status using an order number.

### Admin Portal

- Secure admin login.
- Dashboard with shop information.
- Product management:
  - Add products.
  - Edit product information.
  - Delete products.
  - Manage categories and sub-categories.
  - Set product prices and costs.
  - Manage stock quantities.
  - Upload product pictures to Google Drive.
- Order management:
  - View all customer orders.
  - Accept or reject orders.
  - Mark orders as ready.
  - Mark orders as handed over to the courier.
  - Mark orders as delivered.
  - Add additional costs to orders.
  - Delete orders.
- Coupon management.
- Inventory management.
- View order and stock information.

---

## System Architecture

The application follows a serverless architecture. Google Sheets and Google Drive act as the central storage services, while Google Apps Script works as the API layer between the frontend and Google services.

The system has two main interfaces:

1. Customer Storefront
2. Admin Portal

Both interfaces communicate with the same Google Apps Script API and access the same Google Sheets database.

### Architecture Diagram

```mermaid
flowchart TB
    subgraph FRONTEND["Frontend - Online Shop"]
        HOME["Customer Home Page"]
        ADMIN["Admin Portal"]
        LS[("Browser Local Storage")]
    end

    subgraph API["Google Apps Script - API Layer"]
        PRODUCTS["Product API"]
        ORDERS["Order API"]
        ADMINAPI["Admin API"]
        IMAGES["Image Management API"]
    end

    subgraph BACKEND["Google Services - Backend"]
        SHEETS[("Google Sheets")]
        DRIVE[("Google Drive")]
    end

    WHATSAPP["WhatsApp"]

    HOME -->|"Request products"| PRODUCTS
    PRODUCTS -->|"Read product data"| SHEETS
    SHEETS -->|"Return product data"| PRODUCTS
    PRODUCTS --> HOME

    HOME -->|"Load product pictures"| DRIVE

    HOME <-->|"Cart, wishlist and customer details"| LS

    HOME -->|"Submit order details"| ORDERS
    ORDERS -->|"Save new order"| SHEETS
    ORDERS -->|"Return order confirmation"| HOME
    HOME -->|"Send order message"| WHATSAPP

    ADMIN <-->|"Read and update shop data"| ADMINAPI
    ADMINAPI <-->|"Products, orders, coupons and stock"| SHEETS

    ADMIN -->|"Upload product pictures"| IMAGES
    IMAGES <-->|"Store and manage images"| DRIVE
    IMAGES -->|"Save image URL"| SHEETS

    ADMINAPI -->|"Verify admin permissions"| SHEETS
```

### Architecture Responsibilities

| Component | Responsibility |
|---|---|
| Customer Storefront | Displays products and handles customer shopping activities. |
| Admin Portal | Manages products, orders, coupons and inventory. |
| Google Apps Script | Connects the frontend with Google services and processes requests. |
| Google Sheets | Stores products, orders, coupons, stock and other shop information. |
| Google Drive | Stores product pictures and provides image links. |
| Browser Local Storage | Stores customer cart, wishlist and saved details. |
| WhatsApp | Receives customer order details for shop confirmation. |

---

## How the System Works

### 1. Customer Storefront

The customer opens the website and browses available products.

1. The storefront requests product information from Google Apps Script.
2. Apps Script retrieves product data from Google Sheets.
3. Product information is returned to the storefront.
4. Product pictures are loaded from Google Drive using the image links stored in Google Sheets.
5. Customers add products to their cart or wishlist.
6. Cart and wishlist information is saved in browser local storage.

### 2. Customer Order Submission

When a customer places an order:

1. The customer completes the checkout form.
2. The system calculates the product total, courier charges, discounts and additional charges.
3. A unique order number is generated.
4. Order details are submitted to Google Apps Script.
5. Apps Script validates and saves the order in Google Sheets.
6. The customer receives an order confirmation.
7. A PDF order summary is generated.
8. WhatsApp opens with the order details so the customer can contact the shop.

### 3. Admin Portal

The administrator opens the admin portal and logs in.

1. The admin portal communicates with Google Apps Script.
2. Apps Script verifies admin authentication.
3. The admin portal retrieves shop information from Google Sheets.
4. Administrators can add, update or delete products and manage orders.
5. Product pictures are uploaded to Google Drive.
6. The corresponding image links are saved in Google Sheets.
7. Changes are reflected in the customer storefront when it retrieves updated data.

### 4. Google Sheets and Google Drive

**Google Sheets**

Acts as the main database for:

- Product information.
- Customer orders.
- Coupons.
- Stock quantities.
- Order statuses.
- Administrative information.

**Google Drive**

Acts as the file storage system for:

- Product pictures.
- Additional product images (if implemented).
- Other shop-related image files.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Frontend | HTML5 |
| Styling | CSS3 |
| Programming | JavaScript |
| Database | Google Sheets |
| File Storage | Google Drive |
| API Layer | Google Apps Script |
| Client-side Storage | Browser Local Storage |
| Order Confirmation | WhatsApp |
| PDF Generation | jsPDF or PDF library |
| Hosting | GitHub Pages / Netlify |

---

## Database Structure (Google Sheets)

The Google Spreadsheet contains multiple sheet tabs.

### 1. Items

Stores all product information.

| Column | Description |
|---|---|
| Item ID | Unique product identifier |
| Name | Product name |
| Category | Main category |
| Sub-category | Product sub-category |
| Description | Product description |
| Price | Selling price |
| Cost | Product purchase or production cost |
| Picture | Google Drive image URL |
| Quantity | Available stock |
| Status | Available / Unavailable |

### 2. Orders

Stores all customer orders.

| Column | Description |
|---|---|
| Order No | Unique order number |
| Customer Name | Customer name |
| Phone | Customer contact number |
| Address | Delivery address |
| Location | Customer location |
| Items | Ordered products and quantities |
| Courier | Selected courier company |
| Subtotal | Product total |
| Discount | Applied discount |
| Delivery Cost | Courier charge |
| Additional Cost | Extra order charges |
| Total | Final order total |
| Payment Method | COD / Bank Transfer |
| Status | Current order status |
| Order Date | Order creation date |

### 3. Coupons + qty

Manages discounts and product inventory.

| Column | Description |
|---|---|
| Coupon Code | Unique coupon code |
| Discount Type | Percentage / Fixed |
| Discount Value | Discount amount |
| Expiry Date | Coupon expiration date |
| Item ID | Related product ID |
| Quantity | Available stock quantity |

### 4. Admin pass

Stores or references administrator authentication information.

| Column | Description |
|---|---|
| Admin ID | Administrator identifier |
| Password Hash | Securely stored password hash |

---

## Browser Local Storage

The browser stores temporary customer information.

| Key | Content |
|---|---|
| `wishlist` | Saved product IDs |
| `cart` | Selected products and quantities |
| `personalDetails` | Customer name, phone and address |
| `orderNo` | Last generated order number |

Local storage is used for customer convenience and does not replace Google Sheets as the central database.

---

## Customer Order Flow

```mermaid
flowchart TD
    A["Open Website"] --> B["Load Products from Google Sheets"]
    B --> C["Display Products and Pictures"]
    C --> D["Browse and Filter Products"]
    D --> E["Add to Cart / Wishlist"]
    E --> F["Proceed to Checkout"]
    F --> G["Select Location and Courier"]
    G --> H["Enter Customer Details"]
    H --> I["Select Payment Method"]
    I --> J["Apply Coupon"]
    J --> K["Calculate Final Total"]
    K --> L["Generate Unique Order Number"]
    L --> M["Submit Order to Google Apps Script"]
    M --> N["Save Order in Google Sheets"]
    N --> O["Generate PDF Summary"]
    O --> P["Open WhatsApp with Order Details"]
```

---

## Order Status Lifecycle

Every order follows a status lifecycle managed through the admin portal.

```mermaid
flowchart LR
    A["Placed"] --> B["Accepted"]
    B --> C["Ready"]
    C --> D["Handed to Courier"]
    D --> E["Delivered"]
```

Administrators update order statuses through the order management section.

Customers can check their current order status using their unique order number.

---

## Project Structure

```text
online-shop/
│
├── index.html
│
├── css/
│   └── style.css
│
├── js/
│   ├── app.js
│   ├── shop.js
│   ├── cart.js
│   ├── wishlist.js
│   ├── checkout.js
│   ├── status.js
│   └── admin.js
│
├── assets/
│   ├── logo/
│   ├── icons/
│   └── default-images/
│
├── apps-script/
│   ├── Code.gs
│   ├── Products.gs
│   ├── Orders.gs
│   ├── Admin.gs
│   └── Drive.gs
│
└── README.md
```

---

## Installation and Setup

### 1. Create Google Sheets Database

1. Create a new Google Spreadsheet.
2. Create the following sheet tabs:
   - `Items`
   - `Orders`
   - `Coupons + qty`
   - `Admin pass`
3. Add the required column headers.
4. Keep the spreadsheet private.

### 2. Configure Google Drive

1. Create a folder for product pictures.
2. Configure suitable viewing permissions for product images.
3. Upload product pictures.
4. Store the corresponding image URLs in the Items sheet.

### 3. Configure Google Apps Script

1. Open your Google Spreadsheet.
2. Navigate to **Extensions → Apps Script**.
3. Create the required script files.
4. Implement the API functions.
5. Configure spreadsheet and Drive access.
6. Deploy the project as a Web App.
7. Copy the deployment URL.

### 4. Configure the Frontend

Add the API configuration to your JavaScript configuration file.

```javascript
const API_URL = "YOUR_GOOGLE_APPS_SCRIPT_WEB_APP_URL";

const WHATSAPP_NUMBER = "COUNTRY_CODE_AND_PHONE_NUMBER";
```

### 5. Run the Application

The frontend can be hosted using:

- GitHub Pages
- Netlify
- Other static website hosting services

Open the website URL to access the customer storefront.

Open:

```text
https://your-website.com/#admin
```

to access the admin portal.

---

## Admin Portal

The admin portal is the management interface of the entire online shop.

| Section | Functionality |
|---|---|
| Dashboard | View shop statistics and summaries |
| Products | Add, edit and delete products |
| Categories | Manage product categories |
| Inventory | Manage available stock |
| Orders | View and manage customer orders |
| Coupons | Create and manage discount coupons |
| Settings | Manage shop configuration |

All administrative changes are processed through Google Apps Script and stored in Google Sheets or Google Drive.

---

## Security

- Keep the Google Spreadsheet private.
- Do not expose administrator passwords in frontend JavaScript.
- Verify administrator credentials on the Apps Script backend.
- Use password hashing rather than storing plain-text passwords.
- Validate all admin operations on the backend.
- Restrict product creation, modification and deletion to authorized administrators.
- Validate customer order information before saving.
- Never trust prices, discounts or totals submitted by the browser; recalculate them on the backend.
- Protect customer personal information.
- Do not expose private Drive files or unrestricted spreadsheet access.
- Use appropriate Google Apps Script deployment permissions.

**Important:** A frontend-only password check is not secure. All sensitive operations must be validated by Google Apps Script.

---

## Future Improvements

- [ ] Automatic product cost and profit calculations.
- [ ] Email notifications for new orders.
- [ ] WhatsApp order status notifications.
- [ ] Sales and profit analytics dashboard.
- [ ] Multiple pictures for each product.
- [ ] Product reviews and ratings.
- [ ] Customer accounts and order history.
- [ ] Improved inventory management.
- [ ] Automatic stock reduction after order acceptance.
- [ ] Advanced product search.
- [ ] Responsive mobile-first design.
- [ ] Backup and recovery system.

---

## License

Add your preferred license here (for example, MIT License).

---

**Project:** Online Shop  
**Backend:** Google Sheets + Google Drive  
**API:** Google Apps Script  
**Frontend:** HTML, CSS and JavaScript
