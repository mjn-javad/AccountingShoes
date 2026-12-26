start-welcome =
    Hello { $name } 👋

    Welcome to the bot.

help-message =
    📚 Bot commands

    /start - Start the bot
    /help - Show help
    /profile - View profile
    /menu - Main menu
    /order - Create an order
    /orders - My orders

profile-not-found =
    ❌ User was not found. Please run /start first.

profile-message =
    👤 Profile

    ID: { $id }
    Name: { $name }
    Username: { $username }
    Language: { $language }

echo-empty =
    ❌ Please enter some text.

    Example:
    /echo Hello

menu-title =
    🏠 Main menu

    Select an option:

settings-title =
    ⚙️ Settings

    Select a setting:

language-title =
    🌐 Language

    Select your preferred language:

language-changed =
    ✅ Your language was changed to English.

telegram-profile-title = 👤 Profile

value-not-set = Not set
value-unknown = Unknown

locale-fa = Persian
locale-en = English
locale-ar = Arabic

button-profile = 👤 Profile
button-orders = 🛒 Orders
button-settings = ⚙️ Settings
button-support = 🛟 Support
button-language = 🌐 Language
button-notifications = 🔔 Notifications
button-edit-profile = ✏️ Edit profile
button-back = ⬅️ Back
button-main-menu = 🏠 Main menu

# Portfolio
pf-guest-name = there
pf-home =
    ✦ <b>Digital Product Portfolio</b>

    Hello, { $name }.

    I design and build full-stack websites, mobile applications, and automation systems for Telegram, Instagram, and WhatsApp.

    This portfolio includes two working project simulations. You can follow the customer journey and also use the management workspace—no admin access is required.

    <i>All records and payments are simulated. No real transaction will take place.</i>

pf-services =
    <b>Services</b>

    <b>Full-stack web development</b>
    Responsive websites, e-commerce platforms, dashboards, APIs, databases, payment integration, and deployment.

    <b>Automation and business bots</b>
    Telegram bots and tailored workflows for Instagram and WhatsApp, including sales, support, notifications, and internal operations.

    <b>Application design</b>
    Product structure, user flows, interface design, and implementation planning for mobile and web applications.

    <b>Integration and maintenance</b>
    Connection to existing websites and services, analytics, performance improvements, documentation, and ongoing development.

pf-about =
    <b>About the developer</b>

    I work across product design and full-stack development. My focus is to turn business requirements into a clear, reliable product—not merely a collection of screens or buttons.

    A typical project includes requirement analysis, user-flow design, development, testing, deployment, and maintainable documentation.

    <b>Areas of work</b>
    • Full-stack websites and e-commerce
    • Telegram, Instagram, and WhatsApp automation
    • Mobile and web application design
    • Databases, APIs, payments, and third-party integrations

    Direct contact: <b>@shairut</b>

pf-language-screen =
    <b>Language</b>

    Choose the interface language. Your selection will be saved for future visits.

pf-store-portal =
    <b>Commerce Platform — Project Simulation</b>

    This project has two connected workspaces:

    <b>Customer storefront</b> — browse products, manage a cart, place an order, and track its status.

    <b>Management workspace</b> — review sales, process orders, update inventory, and inspect reports.

    The management workspace is open in this sandbox so you can evaluate the complete product flow.

pf-storefront =
    <b>Northstar Store</b>

    A compact storefront with live cart state, inventory checks, checkout, and order tracking.

    Select a product to view its details.

pf-product-screen =
    <b>{ $title }</b>

    { $description }

    Category: { $category }
    Rating: { $rating } / 5
    Available: { $stock }
    Price: <b>{ $price }</b>{ $cartLine }

    <i>This is a demonstration product.</i>

pf-product-in-cart =
    
    In cart: <b>{ $count }</b>

pf-cart-line = • { $title } × { $quantity }
      { $total }

pf-cart-filled =
    <b>Your cart</b>

    { $items }

    ────────────
    Total: <b>{ $total }</b>

pf-cart-empty =
    <b>Your cart</b>

    Your cart is empty. Add a product to continue through the checkout flow.

pf-checkout =
    <b>Order review</b>

    Items: { $count }
    Subtotal: { $subtotal }
    Delivery: Free standard shipping
    Total: <b>{ $total }</b>

    Confirming the order will create a simulated record. No payment information is requested.

pf-order-success =
    <b>Order created successfully</b>

    Order: <code>#DEMO-2048</code>
    Total: { $total }
    Status: Paid

    You can now track the order as a customer or open the management workspace and process it.

pf-customer-orders-active =
    <b>My orders</b>

    <code>#DEMO-2048</code>
    Status: <b>{ $status }</b>

    Status changes made in the management workspace are reflected here.

pf-customer-orders-empty =
    <b>My orders</b>

    There are no demonstration orders yet. Complete a checkout to create one.

pf-store-admin-dashboard =
    <b>Store Management</b>

    <i>Open demonstration workspace—no admin role required.</i>

    Revenue this month: <b>{ $revenue }</b>
    Orders: { $orders }
    Awaiting fulfilment: { $pending }
    Customers: { $customers }

    Sales are 12.4% higher than the previous period.

pf-admin-orders-demo-line =
    <code>#DEMO-2048</code> — { $status }

pf-admin-orders =
    <b>Order queue</b>

    { $demoOrder }<code>#1048</code> — Processing
    <code>#1047</code> — Shipped

    Select an order to review its operational details.

pf-admin-order-demo =
    <b>Order #DEMO-2048</b>

    Customer: Portfolio visitor
    Payment: Confirmed
    Delivery: Standard shipping
    Total: { $total }
    Status: <b>{ $status }</b>

    Use the controls below to process the order. The customer tracking view will update immediately.

pf-admin-order-sample =
    <b>Order { $order }</b>

    Customer: Sample customer
    Payment: Confirmed
    Total: { $total }
    Status: Processing

    This historical record is read-only in the demonstration.

pf-inventory-line = • { $title }: <b>{ $stock }</b> available
pf-inventory =
    <b>Inventory</b>

    { $items }

    Stock updates in this workspace are immediately reflected in product availability.

pf-store-report =
    <b>Sales report — current month</b>

    Net sales: <b>{ $sales }</b>
    Average order value: { $average }
    Conversion rate: { $conversion }%
    Returning customers: 31%

    <b>Best-selling category:</b> Wearable technology
    <b>Management note:</b> Replenish fast-moving items before the weekend campaign.

pf-finance-dashboard =
    <b>Accounting Workspace</b>

    <i>Interactive management demonstration—no admin role required.</i>

    Cash position: <b>{ $balance }</b>
    Income this month: { $income }
    Expenses this month: { $expense }
    Accounts receivable: { $receivable }
    Posted entries: { $entries }

    Cash flow is positive. Two invoices require follow-up this week.

pf-finance-new =
    <b>New accounting entry — Step 1 of 4</b>

    Select the entry type. This demonstration uses a structured workflow and does not request receipt images.

pf-finance-select-category =
    <b>New accounting entry — Step 2 of 4</b>

    Type: { $type }

    Select the ledger category.

pf-finance-select-amount =
    <b>New accounting entry — Step 3 of 4</b>

    Category: { $category }

    Select a demonstration amount.

pf-finance-review =
    <b>New accounting entry — Step 4 of 4</b>

    Type: { $type }
    Category: { $category }
    Amount: <b>{ $amount }</b>
    Description: Demonstration business entry

    Review the information before posting it to the ledger.

pf-finance-transactions =
    <b>General ledger — recent entries</b>

    { $newEntries }🟢 Product sales  +$4,800
    🔴 Office rent  −$6,500
    🔴 Cloud services  −$420
    🟢 Consulting services  +$3,200

    Entries added during this session appear at the top of the ledger.

pf-finance-invoices =
    <b>Accounts receivable</b>

    <code>INV-3081</code> — Orion Studio — { $first } — Due in 3 days
    <code>INV-3074</code> — Atlas Market — { $second } — Overdue

    Outstanding total: <b>{ $total }</b>

    A production version can generate invoices, schedule reminders, and export records.

pf-finance-report =
    <b>Profit and loss summary</b>

    Net profit: <b>{ $profit }</b>
    Profit margin: { $margin }%
    Operating expenses: { $operating }
    Revenue change: +14.2%

    <b>Observation:</b> Revenue is growing faster than operating costs. Marketing spend should be reviewed by channel before the next allocation.

pf-finance-type-income = Income
pf-finance-type-expense = Expense
pf-finance-category-sales = Product sales
pf-finance-category-services = Professional services
pf-finance-category-rent = Office rent
pf-finance-category-marketing = Marketing

pf-product-air-title = Nova Air 2 Earbuds
pf-product-air-category = Audio
pf-product-air-description = Active noise cancellation, 30-hour battery life, and an 18-month warranty.
pf-product-watch-title = Pulse X Smartwatch
pf-product-watch-category = Wearable technology
pf-product-watch-description = Health monitoring, built-in GPS, and water resistance.
pf-product-bag-title = Urban Pro Backpack
pf-product-bag-category = Lifestyle
pf-product-bag-description = Water-resistant construction, a 16-inch laptop compartment, and ergonomic support.

pf-order-status-paid = Paid
pf-order-status-processing = Processing
pf-order-status-shipped = Shipped

pf-button-store = 🛒 Commerce project
pf-button-accounting = 📊 Accounting project
pf-button-services = 🧰 Services
pf-button-about = 👤 About me
pf-button-language = 🌐 Language
pf-button-contact = Contact @shairut
pf-button-discuss-project = Discuss a project
pf-button-back = ← Back
pf-button-home = ⌂ Home
pf-button-customer-view = Customer storefront
pf-button-management-view = Management workspace
pf-button-cart = Cart ({ $count })
pf-button-my-orders = My orders
pf-button-add-cart = Add to cart
pf-button-checkout = Continue to checkout
pf-button-clear-cart = Clear cart
pf-button-continue-shopping = Continue shopping
pf-button-place-order = Place demonstration order
pf-button-track-order = Track order
pf-button-orders = Orders
pf-button-inventory = Inventory
pf-button-sales-report = Sales report
pf-button-mark-processing = Mark as processing
pf-button-mark-shipped = Mark as shipped
pf-button-restock-air = Add 5 Nova Air units
pf-button-new-entry = New entry
pf-button-transactions = General ledger
pf-button-invoices = Receivables
pf-button-financial-report = Financial report
pf-button-reset-demo = Reset accounting data
pf-button-income = Income
pf-button-expense = Expense
pf-button-save-entry = Post entry

pf-toast-out-of-stock = No additional stock is available.
pf-toast-added-cart = Added to cart.
pf-toast-cart-cleared = Cart cleared.
pf-toast-cart-empty = Your cart is empty.
pf-toast-order-created = Demonstration order created.
pf-toast-status-updated = Order status updated.
pf-toast-stock-updated = Inventory updated.
pf-toast-entry-saved = Accounting entry posted.
pf-toast-demo-reset = Accounting demonstration reset.
pf-toast-language-changed = Language changed to English.
pf-toast-invalid-option = This option is no longer available. Please use the current menu.

pf-help =
    <b>Portfolio help</b>

    /start — Open the portfolio
    /menu — Return to the main menu
    /help — Show this guide

    Use the buttons below each message to navigate. Screens are updated in place to keep the conversation organised.

    The commerce and accounting projects are interactive simulations. All data and payments are fictional.
