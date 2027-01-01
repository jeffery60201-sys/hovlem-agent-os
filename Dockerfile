FROM node:24-alpine
WORKDIR /app
COPY engine.js pipeline.js ./
COPY case/review.js ./case/
COPY studio/model.js studio/recheck.js ./studio/
USER node
ENTRYPOINT ["node","studio/recheck.js"]

