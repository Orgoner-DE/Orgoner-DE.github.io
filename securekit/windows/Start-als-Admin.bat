@echo off
title 2HARD4YOU SecureKit - Windows Abwehr
echo Starte Windows-Abwehr mit Administrator-Rechten (UAC bestaetigen)...
powershell -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell -Verb RunAs -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File \"%~dp0Windows-Abwehr.ps1\"'"
