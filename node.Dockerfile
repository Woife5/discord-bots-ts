FROM node:26-alpine

ARG BOT_NAME

# Day boundaries (tarot, streaks, daily limits) are computed in local time and must match the cron timezone.
ENV TZ=Europe/Vienna

WORKDIR /usr/src

COPY ./${BOT_NAME}.cjs ./bot.cjs

ENTRYPOINT ["node", "./bot.cjs"]
