#!/bin/sh
set -eu
cd /opt/german-bot
apt-get update
apt-get install -y python3 python3-venv python3-pip
python3 -m venv .venv
.venv/bin/pip install --upgrade pip
.venv/bin/pip install -r requirements.txt
cp deploy/german-bot.service /etc/systemd/system/german-bot.service
systemctl daemon-reload
systemctl enable --now german-bot
systemctl --no-pager --full status german-bot
