// Şemalar kurulmadan önce çalışmalı: sayfanın güvenlik ilkesi (CSP) kod üretimine izin vermez.
import { z } from "zod";
z.config({ jitless: true });
