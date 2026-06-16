const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/authController');
const { protect } = require('../middleware/auth');
const validate = require('../middleware/validate');

router.post('/register', ctrl.registerValidators, validate, ctrl.register);
router.post('/login',    ctrl.loginValidators,    validate, ctrl.login);
router.post('/refresh',  ctrl.refreshToken);

router.use(protect);
router.get('/me',                ctrl.getMe);
router.patch('/me',              ctrl.updateProfile);
router.patch('/update-password', ctrl.updatePassword);
router.post('/logout',           ctrl.logout);

module.exports = router;
