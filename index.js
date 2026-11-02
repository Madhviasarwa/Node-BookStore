
require('dotenv').config();

const express = require('express');
const mongoose = require('mongoose');
const session = require('express-session');
const path = require('path');
const Order = require('./models/Order');
const User = require('./models/User');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

// ================= EJS SETUP =================
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ================= MIDDLEWARE =================
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// ================= SESSION =================
app.use(session({
    secret: process.env.SESSION_SECRET || 'dreamyread-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000,
        httpOnly: true,
        sameSite: 'lax'
    }
}));

// Make logged-in user available to EJS pages
app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    next();
});

// ================= CART TOTAL =================
function calculateTotal(cart) {
    return cart.reduce((sum, book) => {
        return sum +
            (Number(book.price) || 0) *
            (Number(book.quantity) || 1);
    }, 0);
}

// ================= HOME =================
app.get('/', (req, res) => {
    res.render('home');
});

// ================= ABOUT =================
app.get('/about', (req, res) => {
    res.render('about');
});

// ================= LOGIN PAGE =================
app.get('/login', (req, res) => {
    res.render('login', { error: null });
});

// ================= LOGIN USER =================
app.post('/login', async (req, res) => {
    try {
        const email = String(req.body.email || '')
            .trim().toLowerCase();
        const password = String(req.body.password || '');

        if (!email || !password) {
            return res.status(400).render('login', {
                error: 'Please enter your email and password.'
            });
        }

        const user = await User.findOne({ email });

        if (!user || !(await bcrypt.compare(password, user.password))) {
            return res.status(401).render('login', {
                error: 'Invalid email or password.'
            });
        }

        req.session.regenerate(async (err) => {
            if (err) {
                console.error('Session Error:', err);
                return res.status(500).send('Unable to log in.');
            }

            try {
                await User.updateOne(
                    { _id: user._id },
                    {
                        $set: { lastLoginAt: new Date() },
                        $inc: { loginCount: 1 }
                    }
                );

                req.session.user = {
                    id: user._id.toString(),
                    fullName: user.fullName,
                    email: user.email
                };

                req.session.save((saveError) => {
                    if (saveError) {
                        console.error(saveError);
                        return res.status(500).send(
                            'Unable to save login session.'
                        );
                    }

                    res.redirect('/');
                });
            } catch (error) {
                console.error('Login Details Error:', error);
                res.status(500).send(
                    'Unable to save login details.'
                );
            }
        });
    } catch (error) {
        console.error('Login Error:', error);
        res.status(500).send('Login failed. Please try again.');
    }
});

// ================= REGISTER PAGE =================
app.get('/register', (req, res) => {
    res.render('register', { error: null });
});

// ================= REGISTER USER =================
app.post('/register', async (req, res) => {
    try {
        const fullName = String(req.body.fullName || '').trim();
        const email = String(req.body.email || '')
            .trim().toLowerCase();
        const password = String(req.body.password || '');

        if (!fullName || !email || !password) {
            return res.status(400).render('register', {
                error: 'Please fill in all fields.'
            });
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).render('register', {
                error: 'Please enter a valid email address.'
            });
        }

        if (password.length < 8) {
            return res.status(400).render('register', {
                error: 'Password must be at least 8 characters.'
            });
        }

        const existingUser = await User.findOne({ email });

        if (existingUser) {
            return res.status(409).render('register', {
                error: 'This email is already registered. Please log in.'
            });
        }

        const hashedPassword = await bcrypt.hash(password, 12);

        await User.create({
            fullName,
            email,
            password: hashedPassword,
            lastLoginAt: null,
            loginCount: 0
        });

        res.redirect('/login');
    } catch (error) {
        console.error('Registration Error:', error);

        if (error.code === 11000) {
            return res.status(409).render('register', {
                error: 'This email is already registered.'
            });
        }

        res.status(500).send('Unable to create your account.');
    }
});

// ================= LOGOUT =================
app.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            console.error('Logout Error:', err);
            return res.status(500).send('Unable to log out.');
        }

        res.clearCookie('connect.sid');
        res.redirect('/');
    });
});

// ================= USER PROFILE PAGE =================
app.get('/profile', async (req, res) => {
    try {
        if (!req.session.user || !req.session.user.id) {
            return res.redirect('/login');
        }

        if (!mongoose.Types.ObjectId.isValid(req.session.user.id)) {
            return res.redirect('/login');
        }

        const user = await User.findById(
            req.session.user.id
        ).select('-password');

        if (!user) {
            return res.redirect('/login');
        }

        // Fetch orders associated with this registered user
        const orders = await Order.find({
            userId: user._id
        }).sort({
            orderDate: -1,
            createdAt: -1
        });

        res.render('profile', {
            user,
            orders
        });
    } catch (error) {
        console.error('Profile Error:', error);
        res.status(500).send('Unable to load your profile.');
    }
});

// ================= UPDATE PROFILE =================
app.post('/profile/update', async (req, res) => {
    try {
        if (!req.session.user || !req.session.user.id) {
            return res.redirect('/login');
        }

        const fullName = String(
            req.body.fullName || ''
        ).trim();

        const email = String(
            req.body.email || ''
        ).trim().toLowerCase();

        if (!fullName || fullName.length > 100) {
            return res.status(400).send(
                'Please enter a valid name (maximum 100 characters).'
            );
        }

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            return res.status(400).send(
                'Please enter a valid email address.'
            );
        }

        const existingUser = await User.findOne({
            email,
            _id: { $ne: req.session.user.id }
        });

        if (existingUser) {
            return res.status(409).send(
                'This email is already registered.'
            );
        }

        const updatedUser = await User.findByIdAndUpdate(
            req.session.user.id,
            {
                $set: {
                    fullName,
                    email
                }
            },
            {
                new: true,
                runValidators: true
            }
        ).select('-password');

        if (!updatedUser) {
            return res.redirect('/login');
        }

        // Refresh session so navbar initial updates
        req.session.user.fullName = updatedUser.fullName;
        req.session.user.email = updatedUser.email;

        req.session.save((err) => {
            if (err) {
                console.error('Profile Session Error:', err);
                return res.status(500).send(
                    'Profile updated, but session could not be refreshed.'
                );
            }

            res.redirect('/profile');
        });
    } catch (error) {
        console.error('Profile Update Error:', error);

        if (error.code === 11000) {
            return res.status(409).send(
                'This email is already registered.'
            );
        }

        res.status(500).send('Unable to update your profile.');
    }
});

// ================= BOOKS PAGE =================
app.get('/books', async (req, res) => {
    try {
        const books = await mongoose.connection.db
            .collection('Books')
            .find({})
            .toArray();

        res.render('books', { books });
    } catch (error) {
        console.error('Books Error:', error);
        res.status(500).send('Unable to load books.');
    }
});

// ================= ADD TO CART =================
app.post('/cart/add/:id', async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).send('Invalid book ID.');
        }

        const book = await mongoose.connection.db
            .collection('Books')
            .findOne({
                _id: new mongoose.Types.ObjectId(req.params.id)
            });

        if (!book) {
            return res.status(404).send('Book not found.');
        }

        const cart = req.session.cart || [];
        const id = book._id.toString();

        const existingBook = cart.find(item => item.id === id);

        if (existingBook) {
            existingBook.quantity =
                Number(existingBook.quantity || 1) + 1;
        } else {
            cart.push({
                id,
                title: book.title || book.name || book.bookName || 'Book',
                author: book.author || 'Unknown Author',
                price: Number(book.price) || 0,
                image: book.image || book.cover ||
                    book.imageUrl || book.coverImage || '',
                quantity: 1
            });
        }

        req.session.cart = cart;
        res.redirect('/cart');
    } catch (error) {
        console.error('Add to Cart Error:', error);
        res.status(500).send('Unable to add book to cart.');
    }
});

// ================= CART PAGE =================
app.get('/cart', (req, res) => {
    const cart = req.session.cart || [];

    res.render('cart', {
        cart,
        total: calculateTotal(cart)
    });
});

// ================= INCREASE QUANTITY =================
app.post('/cart/increase/:id', (req, res) => {
    const cart = req.session.cart || [];
    const book = cart.find(item => item.id === req.params.id);

    if (book) {
        book.quantity = Number(book.quantity || 1) + 1;
    }

    req.session.cart = cart;
    res.redirect('/cart');
});

// ================= DECREASE QUANTITY =================
app.post('/cart/decrease/:id', (req, res) => {
    let cart = req.session.cart || [];
    const book = cart.find(item => item.id === req.params.id);

    if (book) {
        if (Number(book.quantity || 1) > 1) {
            book.quantity = Number(book.quantity) - 1;
        } else {
            cart = cart.filter(item => item.id !== req.params.id);
        }
    }

    req.session.cart = cart;
    res.redirect('/cart');
});

// ================= REMOVE FROM CART =================
app.post('/cart/remove/:id', (req, res) => {
    req.session.cart = (req.session.cart || []).filter(
        item => item.id !== req.params.id
    );

    res.redirect('/cart');
});

// ================= CHECKOUT PAGE =================
app.get('/checkout', (req, res) => {
    const cart = req.session.cart || [];

    if (cart.length === 0) {
        return res.redirect('/cart');
    }

    res.render('checkout', {
        cart,
        total: calculateTotal(cart)
    });
});

// ================= SAVE ORDER AND GENERATE BILL =================
app.post('/bill', async (req, res) => {
    try {
        const cart = req.session.cart || [];

        if (cart.length === 0) {
            return res.redirect('/cart');
        }

        const {
            fullName,
            phone,
            email,
            address,
            city,
            state,
            pincode,
            paymentMethod
        } = req.body;

        if (
            typeof fullName !== 'string' || !fullName.trim() ||
            typeof phone !== 'string' || !phone.trim() ||
            typeof address !== 'string' || !address.trim() ||
            typeof city !== 'string' || !city.trim() ||
            typeof state !== 'string' || !state.trim() ||
            typeof pincode !== 'string' || !pincode.trim()
        ) {
            return res.status(400).send(
                'Please fill in all required customer details.'
            );
        }

        if (!/^[6-9][0-9]{9}$/.test(phone.trim())) {
            return res.status(400).send(
                'Enter a valid 10-digit Indian mobile number.'
            );
        }

        if (!/^[0-9]{6}$/.test(pincode.trim())) {
            return res.status(400).send(
                'Enter a valid 6-digit PIN code.'
            );
        }

        const customerEmail = typeof email === 'string'
            ? email.trim().toLowerCase()
            : '';

        if (
            customerEmail &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)
        ) {
            return res.status(400).send(
                'Enter a valid email address.'
            );
        }

        if (!['COD', 'ONLINE'].includes(paymentMethod)) {
            return res.status(400).send(
                'Please select a payment method.'
            );
        }

        const customer = {
            fullName: fullName.trim(),
            phone: phone.trim(),
            email: customerEmail,
            address: address.trim(),
            city: city.trim(),
            state: state.trim(),
            pincode: pincode.trim()
        };

        const total = calculateTotal(cart);
        const orderId = new mongoose.Types.ObjectId().toString();
        const orderDate = new Date();

        const orderData = {
            orderId,
            customer,
            items: cart.map(book => ({
                bookId: book.id,
                title: book.title || 'Book',
                price: Number(book.price) || 0,
                quantity: Number(book.quantity) || 1
            })),
            total,
            paymentMethod,
            status: 'Placed',
            orderDate
        };

        // Associate order with logged-in account
        if (
            req.session.user &&
            mongoose.Types.ObjectId.isValid(req.session.user.id)
        ) {
            orderData.userId = req.session.user.id;
        }

        await Order.create(orderData);

        console.log('Order saved successfully:', orderId);

        req.session.cart = [];

        req.session.save((sessionError) => {
            if (sessionError) {
                console.error('Session Save Error:', sessionError);
                return res.status(500).send(
                    'Order was saved, but the session could not be updated. ' +
                    'Check the server terminal before retrying.'
                );
            }

            res.render('bill', {
                cart,
                total,
                orderId,
                customer,
                paymentMethod,
                date: orderDate.toLocaleString('en-IN')
            });
        });
    } catch (error) {
        console.error('Save Order Error:', error);
        res.status(500).send(
            'Unable to save your order. Please check the server terminal.'
        );
    }
});

// ================= CATEGORIES =================
app.get('/categories', (req, res) => {
    res.render('categories');
});

// ================= CONTACT =================
app.get('/contact', (req, res) => {
    res.render('contact');
});

// ================= CHECKOUT TEST =================
app.get('/checkout-test', (req, res) => {
    res.send('Checkout route is working!');
});

// ================= 404 =================
app.use((req, res) => {
    res.status(404).send(
        'Page not found: ' + req.method + ' ' + req.path
    );
});

// ================= MONGODB CONNECTION =================
async function startServer() {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error(
                'MONGO_URI is missing from your .env file'
            );
        }

        await mongoose.connect(process.env.MONGO_URI);
        console.log('MongoDB Connected Successfully');

        app.listen(PORT, () => {
            console.log(`Server running at http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error(
            'MongoDB connection failed:',
            error.message
        );
    }
}


startServer();
