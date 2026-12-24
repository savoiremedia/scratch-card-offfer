import React from "react";
import Snowfall from "@/components/Snowfall";
import ScratchCard from "@/components/ScratchCard";
import BgMusic from "@/components/BgMusic";

const Home = () => {
  return (
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <Snowfall />
      <BgMusic />
      <ScratchCard />
    </main>
  );
};

export default Home;
