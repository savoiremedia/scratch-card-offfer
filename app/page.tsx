import React from "react";
import Snowfall from "@/components/Snowfall";
import ScratchCard from "@/components/ScratchCard";
import BgMusic from "@/components/BgMusic";
import Image from "next/image";

const Home = () => {
  return (
    <main className="relative flex min-h-screen items-center justify-center p-4">
      <Image src="/savoire-logo.jpeg" alt="Savoire Logo" width={200} height={100} className="absolute top-5 right-20 rounded-2xl" /> 
      <Snowfall />
      <BgMusic />
      <ScratchCard />
    </main>
  );
};

export default Home;
