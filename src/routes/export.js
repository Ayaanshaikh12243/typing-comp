const express = require("express");
const { Parser } = require("json2csv");
const Competition = require("../models/Competition");
const auth = require("../middleware/auth");
const roleMiddleware = require("../middleware/roleMiddleware");
const logger = require("../config/logger");

const router = express.Router();

// ================= HELPERS =================

const formatDate = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`;
};

const sanitizeFilename = (name) => {
  return name.replace(/[^a-z0-9]/gi, "_").toLowerCase();
};

// ================= EXPORT RANKINGS AS CSV =================

router.get(
  "/:competitionId/csv",
  auth,
  roleMiddleware("organizer", "admin"),
  async (req, res) => {
    try {
      const { competitionId } = req.params;

      const competition = await Competition.findById(competitionId);
      if (!competition) {
        return res.status(404).json({ error: "Competition not found" });
      }

      // 🔐 Organizer ownership check (admin bypass)
      if (
        req.user.role === "organizer" &&
        competition.organizerId &&
        competition.organizerId.toString() !== req.user.id
      ) {
        return res.status(403).json({
          error: "You do not have permission to export this competition",
        });
      }

      if (!competition.finalRankings || competition.finalRankings.length === 0) {
        return res.status(400).json({
          error:
            "No rankings available. Competition may not be completed or has no participants.",
        });
      }

      const csvData = competition.finalRankings.map((ranking) => ({
        Rank: ranking.rank,
        "Participant Name": ranking.participantName,
        "Average WPM": ranking.averageWpm || 0,
        "Average Accuracy": ranking.averageAccuracy
          ? `${ranking.averageAccuracy.toFixed(2)}%`
          : "0%",
        "Rounds Completed": ranking.totalRoundsCompleted || 0,
        "Highest WPM": ranking.highestWpm || 0,
        "Lowest WPM": ranking.lowestWpm || 0,
      }));

      const metadata = [
        { "Competition Name": competition.name },
        { "Competition Code": competition.code },
        { "Total Participants": competition.participants.length },
        { "Total Rounds": competition.totalRounds },
        {
          "Completed On": competition.completedAt
            ? formatDate(competition.completedAt)
            : "N/A",
        },
        { Status: competition.status },
        {},
      ];

      const parser = new Parser({
        fields: [
          "Rank",
          "Participant Name",
          "Average WPM",
          "Average Accuracy",
          "Rounds Completed",
          "Highest WPM",
          "Lowest WPM",
        ],
      });

      const rankingsCSV = parser.parse(csvData);
      const metadataCSV = new Parser({ header: false }).parse(metadata);
      const fullCSV = `${metadataCSV}\n\n${rankingsCSV}`;

      const filename = `${sanitizeFilename(
        competition.name
      )}_rankings_${formatDate(new Date())}.csv`;

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`
      );

      logger.info(`✓ CSV export by ${req.user.role}: ${competition.code}`);
      res.send(fullCSV);
    } catch (error) {
      logger.error("CSV export error:", error);
      res.status(500).json({ error: "Failed to export rankings" });
    }
  }
);

// ================= EXPORT RANKINGS AS JSON =================

router.get(
  "/:competitionId/json",
  auth,
  roleMiddleware("organizer", "admin"),
  async (req, res) => {
    try {
      const { competitionId } = req.params;

      const competition = await Competition.findById(competitionId);
      if (!competition) {
        return res.status(404).json({ error: "Competition not found" });
      }

      if (
        req.user.role === "organizer" &&
        competition.organizerId &&
        competition.organizerId.toString() !== req.user.id
      ) {
        return res.status(403).json({
          error: "You do not have permission to export this competition",
        });
      }

      if (!competition.finalRankings || competition.finalRankings.length === 0) {
        return res.status(400).json({
          error:
            "No rankings available. Competition may not be completed or has no participants.",
        });
      }

      const exportData = {
        competition: {
          id: competition._id,
          name: competition.name,
          code: competition.code,
          status: competition.status,
          totalRounds: competition.totalRounds,
          roundsCompleted: competition.roundsCompleted,
          totalParticipants: competition.participants.length,
          createdAt: competition.createdAt,
          completedAt: competition.completedAt,
        },
        finalRankings: competition.finalRankings,
        exportedAt: new Date(),
        exportedBy: req.user.email,
        exportedByRole: req.user.role,
      };

      const filename = `${sanitizeFilename(
        competition.name
      )}_rankings_${formatDate(new Date())}.json`;

      res.setHeader("Content-Type", "application/json");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`
      );

      logger.info(`✓ JSON export by ${req.user.role}: ${competition.code}`);
      res.json(exportData);
    } catch (error) {
      logger.error("JSON export error:", error);
      res.status(500).json({ error: "Failed to export rankings" });
    }
  }
);

// ================= EXPORT ROUND DETAILS CSV =================

router.get(
  "/:competitionId/rounds/csv",
  auth,
  roleMiddleware("organizer", "admin"),
  async (req, res) => {
    try {
      const { competitionId } = req.params;

      const competition = await Competition.findById(competitionId);
      if (!competition) {
        return res.status(404).json({ error: "Competition not found" });
      }

      if (
        req.user.role === "organizer" &&
        competition.organizerId &&
        competition.organizerId.toString() !== req.user.id
      ) {
        return res.status(403).json({
          error: "You do not have permission to export this competition",
        });
      }

      const roundData = [];
      competition.rounds.forEach((round) => {
        round.results.forEach((result) => {
          roundData.push({
            "Round Number": round.roundNumber,
            "Participant Name": result.participantName,
            WPM: result.wpm,
            Accuracy: result.accuracy
              ? `${result.accuracy.toFixed(2)}%`
              : "0%",
            Errors: result.errors || 0,
            Backspaces: result.backspaces || 0,
            Rank: result.rank,
          });
        });
      });

      if (roundData.length === 0) {
        return res.status(400).json({ error: "No round data available" });
      }

      const csv = new Parser().parse(roundData);

      const filename = `${sanitizeFilename(
        competition.name
      )}_rounds_${formatDate(new Date())}.csv`;

      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${filename}"`
      );

      logger.info(`✓ Round CSV export by ${req.user.role}: ${competition.code}`);
      res.send(csv);
    } catch (error) {
      logger.error("Round CSV export error:", error);
      res.status(500).json({ error: "Failed to export round details" });
    }
  }
);

module.exports = router;
