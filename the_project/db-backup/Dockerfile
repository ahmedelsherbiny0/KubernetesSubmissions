FROM node:20-alpine

RUN apk add --no-cache postgresql17-client

WORKDIR /usr/src/app

COPY package.json package-lock.json* ./
RUN npm install --omit=dev

COPY backup.js ./

CMD ["node", "backup.js"]
