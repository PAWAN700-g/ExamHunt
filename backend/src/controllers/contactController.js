const prisma = require("../lib/prisma");

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

exports.submitContactMessage = async (req, res) => {
  try {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const subject = typeof req.body.subject === "string" ? req.body.subject.trim() : "";
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";

    if (name.length < 2 || name.length > 80) {
      return res.status(400).json({ error: "Name must be between 2 and 80 characters." });
    }
    if (!EMAIL_REGEX.test(email)) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    if (subject.length < 3 || subject.length > 150) {
      return res.status(400).json({ error: "Subject must be between 3 and 150 characters." });
    }
    if (message.length < 10 || message.length > 2000) {
      return res.status(400).json({ error: "Message must be between 10 and 2000 characters." });
    }

    const saved = await prisma.contactMessage.create({
      data: { name, email, subject, message },
      select: { id: true, createdAt: true },
    });

    return res.status(201).json({
      message: "Your message has been sent to ExamHunt support.",
      id: saved.id,
      createdAt: saved.createdAt,
    });
  } catch (error) {
    console.error("Contact Form Error:", error);
    return res.status(500).json({ error: "Failed to save your message." });
  }
};

exports.listContactMessages = async (req, res) => {
  try {
    const messages = await prisma.contactMessage.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
    });
    return res.status(200).json({ messages });
  } catch (error) {
    console.error("List Contact Messages Error:", error);
    return res.status(500).json({ error: "Failed to retrieve messages." });
  }
};
