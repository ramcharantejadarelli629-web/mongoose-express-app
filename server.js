import express from "express";
import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

const app = express();
const port = process.env.PORT || 8080;

//Middleware
app.use(express.json());

// MongoDB connection
const mongoUrl = process.env.MONGO_FULL_URI || process.env.MONGO_URI;

if (mongoUrl) {
  mongoose
    .connect(mongoUrl, { serverSelectionTimeoutMS: 3000 })
    .then(() => console.log("Connected to MongoDB"))
    .catch((err) =>
      console.warn("MongoDB unreachable, using in-memory store:", err.message),
    );
} else {
  console.warn(
    "Warning: MONGO_FULL_URI / MONGO_URI is not set. Using in-memory store.",
  );
}

const movieSchema = new mongoose.Schema({
  title: { type: String, required: true },
  director: String,
  genre: { type: String, required: true },
  year: { type: Number, required: true },
});

const Movie = mongoose.model("Movie", movieSchema);

// In-memory fallback store when MongoDB is not connected
const memoryMovies = [
  {
    _id: new mongoose.Types.ObjectId().toString(),
    title: "Inception",
    director: "Christopher Nolan",
    genre: "Sci-Fi",
    year: 2010,
  },
  {
    _id: new mongoose.Types.ObjectId().toString(),
    title: "Interstellar",
    director: "Christopher Nolan",
    genre: "Sci-Fi",
    year: 2014,
  },
];

const isDbConnected = () => mongoose.connection.readyState === 1;

//Test route
app.get("/", (req, res) => {
  res.status(200).json({
    message: "Movies server running",
    database: isDbConnected() ? "mongodb" : "in-memory",
    endpoints: {
      listMovies: "GET /api/v1/movies",
      filterByGenre: "GET /api/v1/movies?genre=Sci-Fi",
      getMovie: "GET /api/v1/movies/:id",
      createMovie: "POST /api/v1/movies",
      updateMovie: "PUT /api/v1/movies/:id",
      deleteMovie: "DELETE /api/v1/movies/:id",
    },
  });
});

// CRUD API endpoints

// Create a new movie - POST /api/v1/movies
app.post("/api/v1/movies", async (req, res) => {
  try {
    const { title, director, genre, year } = req.body;
    if (!title || !genre || !year) {
      return res
        .status(400)
        .json({ message: "Title, genre, and year are required" });
    }
    if (isDbConnected()) {
      const newMovie = new Movie({ title, director, genre, year });
      const savedMovie = await newMovie.save();
      return res
        .status(201)
        .json({ message: "Movie created successfully", data: savedMovie });
    }
    const savedMovie = {
      _id: new mongoose.Types.ObjectId().toString(),
      title,
      director,
      genre,
      year: Number(year),
    };
    memoryMovies.push(savedMovie);
    res
      .status(201)
      .json({ message: "Movie created successfully", data: savedMovie });
  } catch (err) {
    throw err;
  }
});

// Get all movies - GET /api/v1/movies
// Get movies by genre - GET /api/v1/movies?genre=genreName
app.get("/api/v1/movies", async (req, res) => {
  try {
    const genre = req.query.genre;
    const query = genre ? { genre } : {};
    const movies = isDbConnected()
      ? await Movie.find(query)
      : memoryMovies.filter((m) => !genre || m.genre === genre);
    res
      .status(200)
      .json({ message: "Movies fetched successfully", data: movies });
  } catch (err) {
    throw err;
  }
});

// Get a movie by ID - GET /api/v1/movies/:id
app.get("/api/v1/movies/:id", async (req, res) => {
  try {
    const movieId = req.params.id;
    const movie = isDbConnected()
      ? mongoose.Types.ObjectId.isValid(movieId)
        ? await Movie.findById(movieId)
        : null
      : memoryMovies.find((m) => m._id === movieId);
    if (!movie) {
      return res.status(404).json({ message: "Movie not found" });
    }
    res
      .status(200)
      .json({ message: "Movie fetched successfully", data: movie });
  } catch (err) {
    throw err;
  }
});

// Update a movie by ID - PUT /api/v1/movies/:id
app.put("/api/v1/movies/:id", async (req, res) => {
  try {
    const movieId = req.params.id;
    const { title, director, genre, year } = req.body;
    let updatedMovie = null;
    if (isDbConnected()) {
      if (mongoose.Types.ObjectId.isValid(movieId)) {
        updatedMovie = await Movie.findByIdAndUpdate(
          movieId,
          { title, director, genre, year },
          { new: true, runValidators: true },
        );
      }
    } else {
      const idx = memoryMovies.findIndex((m) => m._id === movieId);
      if (idx !== -1) {
        memoryMovies[idx] = {
          ...memoryMovies[idx],
          ...(title !== undefined && { title }),
          ...(director !== undefined && { director }),
          ...(genre !== undefined && { genre }),
          ...(year !== undefined && { year: Number(year) }),
        };
        updatedMovie = memoryMovies[idx];
      }
    }
    if (!updatedMovie) {
      return res.status(404).json({ message: "Movie not found" });
    }
    res
      .status(200)
      .json({ message: "Movie updated successfully", data: updatedMovie });
  } catch (err) {
    throw err;
  }
});

// Delete a movie by ID - DELETE /api/v1/movies/:id
app.delete("/api/v1/movies/:id", async (req, res) => {
  try {
    const movieId = req.params.id;
    let deletedMovie = null;
    if (isDbConnected()) {
      if (mongoose.Types.ObjectId.isValid(movieId)) {
        deletedMovie = await Movie.findByIdAndDelete(movieId);
      }
    } else {
      const idx = memoryMovies.findIndex((m) => m._id === movieId);
      if (idx !== -1) {
        deletedMovie = memoryMovies.splice(idx, 1)[0];
      }
    }
    if (!deletedMovie) {
      return res.status(404).json({ message: "Movie not found" });
    }
    res
      .status(200)
      .json({ message: "Movie deleted successfully", data: deletedMovie });
  } catch (err) {
    throw err;
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({ message: "Internal Server Error" });
});

// 404 Not Found middleware
app.use((req, res) => {
  res.status(404).json({ message: "Route not found" });
});

// Start the server
app.listen(port, () => {
  console.log(`Server is running on port ${port}`);
});