# استخدام صورة Node.js الرسمية
# Use official Node.js image
FROM node:22-alpine

# تعيين مجلد العمل
# Set working directory
WORKDIR /app

# نسخ ملفات الحزم
# Copy package files
COPY package.json pnpm-lock.yaml ./

# تثبيت pnpm
# Install pnpm
RUN npm install -g pnpm

# تثبيت المتطلبات
# Install dependencies
RUN pnpm install --frozen-lockfile

# نسخ الكود المصدري
# Copy source code
COPY . .

# بناء المشروع
# Build project
RUN pnpm run build

# تعريض المنفذ
# Expose port
EXPOSE 3000

# متغيرات البيئة الافتراضية
# Default environment variables
ENV NODE_ENV=production
ENV PORT=3000

# تشغيل الخادم
# Start server
CMD ["pnpm", "run", "start"]
