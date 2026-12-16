import express from "express";
import api from "../api/analyze.js";
api.use(express.static("dist"));
api.listen(Number(process.env.PORT || 3000), "127.0.0.1");
