// server.js
import axios from 'axios';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import rateLimit from 'express-rate-limit';
import nodemailer from 'nodemailer';
import sanitizeHtml from 'sanitize-html';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

// 🧤 Rate limiter — prevent spam
const limiter = rateLimit({
  windowMs: 30 * 1000, // 1 request per 30 seconds
  max: 3,
  message: { error: 'Please wait before sending another message.' },
});
app.use('/api/contact', limiter);

// 🧼 Sanitize helper
const clean = input =>
  sanitizeHtml(input, { allowedTags: [], allowedAttributes: {} });

// 📧 Create transporter for nodemailer
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'smtp.gmail.com',
  port: process.env.SMTP_PORT || 587,
  secure: false, // true for 465, false for other ports
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS,
  },
});

// 📩 POST route for sending emails securely
app.post('/api/contact', async (req, res) => {
  const { name, email, message, captchaToken } = req.body;

  // Log request for debugging
  console.log('Received request:', {
    name,
    email,
    message: message?.substring(0, 20),
    hasCaptcha: !!captchaToken,
  });

  // Validate fields
  if (!name || !email || !message) {
    console.log('Validation failed:', {
      name: !!name,
      email: !!email,
      message: !!message,
    });
    return res.status(400).json({ error: 'All fields are required.' });
  }

  // Validate captcha token
  if (!captchaToken) {
    console.log('Missing captcha token');
    return res.status(400).json({ error: 'Please complete the CAPTCHA.' });
  }

  try {
    // 🧠 Verify reCAPTCHA
    const captchaRes = await axios.post(
      `https://www.google.com/recaptcha/api/siteverify`,
      null,
      {
        params: {
          secret: process.env.RECAPTCHA_SECRET_KEY,
          response: captchaToken,
        },
      }
    );

    if (!captchaRes.data.success) {
      return res.status(400).json({ error: 'Captcha verification failed.' });
    }

    // 🧹 Sanitize data
    const safeName = clean(name);
    const safeEmail = clean(email);
    const safeMessage = clean(message);

    // 📨 Send email using nodemailer
    const mailOptions = {
      from: safeEmail, // Sender email
      to: process.env.RECEIVER_EMAIL || safeEmail, // Receiver email (your email)
      replyTo: safeEmail, // Reply to the person who filled the form
      subject: `New Message from Your Personal Portfolio ${safeName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; background-color: #f9f9f9;">
          <div style="background-color: white; padding: 30px; border-radius: 10px; box-shadow: 0 2px 10px rgba(0,0,0,0.1);">
            <h2 style="color: #333; border-bottom: 3px solid #7c3aed; padding-bottom: 10px;">
              New Contact Form Message
            </h2>
            
            <div style="margin-top: 30px;">
              <p style="color: #666; line-height: 1.6;">
                <strong style="color: #7c3aed;">From:</strong> ${safeName}<br>
                <strong style="color: #7c3aed;">Email:</strong> <a href="mailto:${safeEmail}" style="color: #7c3aed;">${safeEmail}</a>
              </p>
            </div>

            <div style="margin-top: 30px; padding: 20px; background-color: #f5f5f5; border-left: 4px solid #7c3aed; border-radius: 5px;">
              <h3 style="color: #333; margin-top: 0;">Message:</h3>
              <p style="color: #555; white-space: pre-wrap; line-height: 1.8;">
                ${safeMessage}
              </p>
            </div>

            <div style="margin-top: 30px; padding-top: 20px; border-top: 1px solid #ddd; text-align: center;">
              <p style="color: #999; font-size: 12px;">
                This email was sent from your portfolio contact form.
              </p>
            </div>
          </div>
        </div>
      `,
      text: `
New Contact Form Message

From: ${safeName}
Email: ${safeEmail}
 
Message:
${safeMessage}
      `,
    };

    // Send email
    const info = await transporter.sendMail(mailOptions);
    console.log('✅ Email sent successfully:', info.messageId);

    res.json({
      message: 'Email sent successfully!',
      messageId: info.messageId,
    });
  } catch (error) {
    console.error('❌ Nodemailer error:', error.message);
    res.status(500).json({ error: 'Server error while sending email.' });
  }
});
app.listen(process.env.PORT || 5000, () => {
  console.log(`✅ Server running on port ${process.env.PORT || 5000}`);
});
